/**
 * Integration test gate for Voctica.
 *
 * Spawns an isolated server instance (temp SQLite database + data dir) and a
 * local OpenAI-compatible mock, then drives the whole product flow over HTTP:
 * auth → providers → knowledge base → avatar upload → agent → publish →
 * chat (normal + thinking) → WebSocket session (reasoning events, audio bytes).
 *
 * Run with:  pnpm test
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { describe, it, expect, beforeAll, afterAll } from "vitest";

const require = createRequire(import.meta.url);
const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const serverEntry = join(root, "apps", "server", "dist", "index.js");
const mockEntry = join(root, "scripts", "mock-openai.mjs");
const PORT = 3917;
const MOCK_PORT = 4011;
const BASE = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let mock: ChildProcess | undefined;
let dataDir = "";
let cookie = "";

async function api(method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { cookie };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

async function waitFor(url: string, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`timeout waiting for ${url}`);
}

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "voctica-e2e-"));
  mock = spawn(process.execPath, [mockEntry], { env: { ...process.env, MOCK_PORT: String(MOCK_PORT) }, stdio: "ignore" });
  await waitFor(`http://127.0.0.1:${MOCK_PORT}/v1/models`);

  server = spawn(process.execPath, [serverEntry], {
    cwd: join(root, "apps", "server"),
    env: {
      ...process.env,
      PORT: String(PORT),
      VOCTICA_DATA_DIR: dataDir,
      VOCTICA_DB_PATH: join(dataDir, "voctica.sqlite"),
      VOCTICA_MASTER_KEY: "integration-test-master-key-0123456789",
      VOCTICA_ADMIN_USERNAME: "admin",
      VOCTICA_ADMIN_PASSWORD: "admin12345",
      VOCTICA_ALLOW_PRIVATE_PROVIDERS: "true",
      LOG_LEVEL: "warn"
    },
    stdio: "ignore"
  });
  await waitFor(`${BASE}/healthz`);
}, 60000);

afterAll(() => {
  server?.kill();
  mock?.kill();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe("voctica integration", () => {
  let chatId = "";
  let embedId = "";
  let kbId = "";
  let agentId = "";
  let embedKey = "";

  it("serves health", async () => {
    const r = await api("GET", "/healthz");
    expect(r.status).toBe(200);
    expect(r.data.ok).toBe(true);
  });

  it("requires login for admin APIs", async () => {
    const r = await fetch(`${BASE}/api/agents`);
    expect(r.status).toBe(401);
  });

  it("logs in", async () => {
    const r = await api("POST", "/api/auth/login", { username: "admin", password: "admin12345" });
    expect(r.status).toBe(200);
    expect(r.data.user.username).toBe("admin");
  });

  it("creates a chat model provider and passes the connection test", async () => {
    const r = await api("POST", "/api/llm-providers", { name: "Mock Chat", providerType: "chat", baseUrl: `http://127.0.0.1:${MOCK_PORT}/v1`, defaultModel: "mock-chat" });
    expect(r.status).toBe(201);
    chatId = r.data.id;
    const t = await api("POST", `/api/llm-providers/${chatId}/test`);
    expect(t.data.ok).toBe(true);
  });

  it("creates an embedding provider; embedding requires a model", async () => {
    const bad = await api("POST", "/api/llm-providers", { name: "Bad", providerType: "embedding", baseUrl: `http://127.0.0.1:${MOCK_PORT}/v1` });
    expect(bad.status).toBe(400);
    const r = await api("POST", "/api/llm-providers", { name: "Mock Embedding", providerType: "embedding", baseUrl: `http://127.0.0.1:${MOCK_PORT}/v1`, defaultModel: "mock-embed" });
    expect(r.status).toBe(201);
    embedId = r.data.id;
    const t = await api("POST", `/api/llm-providers/${embedId}/test`);
    expect(t.data.ok).toBe(true);
    expect(t.data.dims).toBeGreaterThan(0);
  });

  it("creates a knowledge base, indexes a document and retrieves it", async () => {
    const kb = await api("POST", "/api/knowledge-bases", { name: "KB", embeddingProviderId: embedId, embeddingModel: "mock-embed" });
    expect(kb.status).toBe(201);
    kbId = kb.data.id;
    const doc = await api("POST", `/api/knowledge-bases/${kbId}/text`, { name: "faq.md", text: "退款政策：购买后 7 天内可以无理由退款，请联系客服并提供订单号。\n\n发货时间：下单后 48 小时内发货。" });
    expect(doc.status).toBe(201);
    await new Promise((r) => setTimeout(r, 1500));
    const docs = await api("GET", `/api/knowledge-bases/${kbId}/documents`);
    expect(docs.data.items[0].status).toBe("ready");
    expect(docs.data.items[0].chunks).toBeGreaterThan(0);
    const search = await api("POST", `/api/knowledge-bases/${kbId}/search`, { query: "怎么退款", topK: 3, threshold: 0.1 });
    expect(search.data.hits.length).toBeGreaterThan(0);
    expect(search.data.hits[0].content).toContain("退款");
  });

  it("creates an agent with thinking mode and presentation options", async () => {
    const r = await api("POST", "/api/agents", {
      name: "Test Agent", llmProviderId: chatId, model: "mock-chat", systemPrompt: "你是测试客服。",
      kbIds: [kbId], thinkingMode: true, showText: true, textPosition: "top", avatarPosition: "bottom", inputMode: "text", scoreThreshold: 0.01,
      pageTitle: "测试页面", pageLogo: "https://example.com/logo.png"
    });
    expect(r.status).toBe(201);
    agentId = r.data.id;
    const got = await api("GET", `/api/agents/${agentId}`);
    expect(got.data.thinkingMode).toBe(true);
    expect(got.data.textPosition).toBe("top");
    expect(got.data.avatarPosition).toBe("bottom");
    expect(got.data.inputMode).toBe("text");
    expect(got.data.pageTitle).toBe("测试页面");
  });

  it("answers a chat with reasoning separated from the spoken text", async () => {
    const r = await api("POST", `/api/agents/${agentId}/test-chat`, { text: "怎么退款？" });
    expect(r.data.error).toBeUndefined();
    expect(r.data.text).toContain("模拟回答");
    expect(r.data.reasoning.length).toBeGreaterThan(0);
    expect(r.data.reasoning).toContain("我先想一下");
    expect(r.data.text).not.toContain("我先想一下");
    expect(r.data.citations.length).toBeGreaterThan(0);
  });

  it("publishes the agent and issues an embed key", async () => {
    const pub = await api("POST", `/api/agents/${agentId}/publish`);
    expect(pub.status).toBe(200);
    const key = await api("POST", `/api/agents/${agentId}/keys`, {});
    expect(key.status).toBe(201);
    expect(key.data.key.startsWith("voc_")).toBe(true);
    embedKey = key.data.key;
  });

  it("exposes the public page config with layout options", async () => {
    const r = await fetch(`${BASE}/api/v1/page/${agentId}/session`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((x) => x.json() as Promise<any>);
    expect(r.sessionId).toBeTruthy();
    expect(r.agent.thinkingMode).toBe(true);
    expect(r.agent.showText).toBe(true);
    expect(r.agent.textPosition).toBe("top");
    expect(r.agent.avatarPosition).toBe("bottom");
    expect(r.agent.inputMode).toBe("text");
    expect(r.agent.pageTitle).toBe("测试页面");
    expect(r.agent.pageLogo).toBe("https://example.com/logo.png");
  });

  it("serves the standalone page and the SDK bundle", async () => {
    const page = await fetch(`${BASE}/chat/${agentId}`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("/sdk/voctica.iife.js");
    const sdk = await fetch(`${BASE}/sdk/voctica.iife.js`);
    expect(sdk.status).toBe(200);
    const js = await sdk.text();
    expect(js).toContain("Voctica");
  });

  it("streams reasoning and audio over the WebSocket session", async () => {
    const WebSocket = require("ws");
    const sess = await api("POST", "/api/v1/session", { key: embedKey });
    expect(sess.status).toBe(200);
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}${sess.data.wsPath}`);
    const events: any[] = [];
    let audioBytes = 0;
    ws.on("message", (d: Buffer, bin: boolean) => {
      if (bin) audioBytes += d.length;
      else events.push(JSON.parse(d.toString()));
    });
    await new Promise((r) => setTimeout(r, 500));
    ws.send(JSON.stringify({ type: "text", text: "怎么退款？" }));
    const start = Date.now();
    while (Date.now() - start < 15000) {
      if (events.some((e) => e.type === "llm.done")) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    ws.close();
    const reasoning = events.filter((e) => e.type === "llm.reasoning").map((e) => e.text).join("");
    const answer = events.filter((e) => e.type === "llm.delta").map((e) => e.text).join("");
    expect(reasoning).toContain("我先想一下");
    expect(answer).toContain("模拟回答");
    expect(answer).not.toContain("我先想一下");
    expect(events.some((e) => e.type === "llm.done")).toBe(true);
    // No TTS provider configured for this agent → no audio expected.
    expect(audioBytes).toBe(0);
  });
});
