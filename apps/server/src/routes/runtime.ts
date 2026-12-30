import type { FastifyInstance } from "fastify";

interface WsLike {
  readyState: number;
  send(data: unknown): void;
  on(event: "message", cb: (raw: Buffer | string, isBinary: boolean) => void): void;
  on(event: "close", cb: () => void): void;
  close(code?: number, reason?: string): void;
}
type WebSocket = WsLike;

import { newId, sha256Hex, splitSentences, openAiCompatibleLlm, openAiAsr } from "@voctica/core";
import type { ChatMessage } from "@voctica/core";
import { getCtx, nowIso, row, rows } from "../ctx.js";
import { loadRuntimeAgent, retrieve, buildMessages, answerStream, type RuntimeAgent } from "./runtime-core.js";

interface SessionState {
  agent: RuntimeAgent;
  history: ChatMessage[];
  abort?: AbortController;
}

const sessions = new Map<string, SessionState>();

export function findKeyByPlain(plain: string | undefined): any | null {
  if (!plain) return null;
  const hash = sha256Hex(plain);
  const key = row<any>("SELECT * FROM agent_keys WHERE key_hash=?", [hash]);
  if (!key || !key.enabled) return null;
  return key;
}

export function checkOrigin(key: any, origin: string | undefined): boolean {
  let origins: string[] = [];
  try {
    origins = JSON.parse(key.origins_json ?? "[]");
  } catch {
    origins = [];
  }
  if (origins.length === 0) return true; // no restriction configured
  if (!origin) return false;
  return origins.some((o) => origin === o || origin.startsWith(o.replace(/\/$/, "") + "/"));
}

/** Public config for the SDK: no secrets, only display/runtime data. */
export function publicAgentConfig(agent: RuntimeAgent) {
  const avatar = agent.avatarId ? row<any>("SELECT * FROM avatars WHERE id=?", [agent.avatarId]) : null;
  const assets = avatar ? rows<any>("SELECT * FROM avatar_assets WHERE avatar_id=?", [avatar.id]) : [];
  const by = (k: string) => assets.find((a) => a.kind === k);
  return {
    id: agent.id,
    name: agent.name,
    greeting: agent.greeting,
    status: agent.status,
    sampling: { maxTurns: agent.maxTurns },
    thinkingMode: agent.thinkingMode,
    showText: agent.showText,
    textPosition: agent.textPosition,
    avatarPosition: agent.avatarPosition,
    inputMode: agent.inputMode,
    pageTitle: agent.pageTitle || agent.name,
    pageLogo: agent.pageLogo || "",
    tts: agent.tts ? { vendor: (agent.tts.cfg as any).vendor ?? agent.tts.cfg.kind, voice: agent.tts.voice, speed: agent.tts.speed } : null,
    asr: agent.asr ? { vendor: (agent.asr as any).vendor ?? agent.asr.kind, language: agent.asrLanguage } : null,
    avatar: avatar
      ? {
          keyColor: avatar.key_color,
          chroma: avatar.chroma_json ? JSON.parse(avatar.chroma_json) : null,
          coverUrl: avatar.cover_path ? `/media/${avatar.cover_path}` : null,
          idle: by("idle") ? `/media/${by("idle").path}` : null,
          talking: by("talking") ? `/media/${by("talking").path}` : null
        }
      : null
  };
}

export function registerRuntimeRoutes(app: FastifyInstance): void {
  /** SDK entry: exchange agent key for a session + public config. */
  app.post("/api/v1/session", async (req, reply) => {
    const body = (req.body as any) ?? {};
    const plain = body.key ?? req.headers["x-voctica-key"];
    const key = findKeyByPlain(plain);
    if (!key) { reply.code(401); return { error: "invalid_key" }; }
    if (!checkOrigin(key, req.headers.origin ?? body.origin)) { reply.code(403); return { error: "origin_not_allowed" }; }
    const agent = loadRuntimeAgent(key.agent_id);
    if (!agent) { reply.code(404); return { error: "agent_not_found" }; }
    if (agent.status !== "published") { reply.code(403); return { error: "agent_not_published" }; }
    const sessionId = newId("ses");
    sessions.set(sessionId, { agent, history: [] });
    getCtx().db.prepare("UPDATE agent_keys SET last_used_at=? WHERE id=?").run(nowIso(), key.id);
    return { sessionId, wsPath: `/api/v1/session/${sessionId}/ws`, agent: publicAgentConfig(agent) };
  });

  /** Public standalone page mode: create a session for a published agent by id (no key). */
  app.post("/api/v1/page/:agentId/session", async (req, reply) => {
    const agentId = (req.params as any).agentId;
    const agent = loadRuntimeAgent(agentId);
    if (!agent || agent.status !== "published") { reply.code(403); return { error: "agent_not_available" }; }
    const sessionId = newId("ses");
    sessions.set(sessionId, { agent, history: [] });
    return { sessionId, wsPath: `/api/v1/session/${sessionId}/ws`, agent: publicAgentConfig(agent) };
  });

  /** Public embed page info (used by the standalone SDK page). */
  app.get("/api/v1/embed/:key", async (req, reply) => {
    const key = findKeyByPlain((req.params as any).key);
    if (!key) { reply.code(401); return { error: "invalid_key" }; }
    if (!checkOrigin(key, req.headers.origin ?? (req.query as any).origin)) { reply.code(403); return { error: "origin_not_allowed" }; }
    const agent = loadRuntimeAgent(key.agent_id);
    if (!agent || agent.status !== "published") { reply.code(403); return { error: "agent_not_available" }; }
    return { agent: publicAgentConfig(agent) };
  });

  /** Simple SSE/text chat for the admin playground. */
  app.post("/api/agents/:id/test-chat", async (req) => {
    const id = (req.params as any).id;
    const agent = loadRuntimeAgent(id);
    if (!agent) return { error: "agent_not_found" };
    const body = (req.body as any) ?? {};
    const question = String(body.text ?? "").trim();
    if (!question) return { error: "text_required" };
    const started = Date.now();
    let hits: any[] = [];
    try {
      hits = await retrieve(agent, question);
    } catch (error) {
      return { error: `retrieval_failed: ${(error as Error).message}` };
    }
    const messages = buildMessages(agent, hits, (body.history ?? []) as ChatMessage[], question);
    let text = "";
    let reasoning = "";
    try {
      for await (const ev of answerStream({ ...agent, tts: null }, messages)) {
        if (ev.type === "reasoning" && ev.text) reasoning += ev.text;
        if (ev.type === "delta" && ev.text) text += ev.text;
      }
    } catch (error) {
      return { error: `llm_failed: ${(error as Error).message}` };
    }
    return { text, reasoning, citations: hits.map((h) => ({ docName: h.docName, ord: h.ord, score: h.score })), tookMs: Date.now() - started, hasTts: Boolean(agent.tts) };
  });
}

export function sessionState(sessionId: string): SessionState | undefined {
  return sessions.get(sessionId);
}

export function registerSessionSocket(app: FastifyInstance): void {
  app.get("/api/v1/session/:sid/ws", { websocket: true }, (socket: WebSocket, req) => {
    const sid = (req.params as any).sid as string;
    const state = sessions.get(sid);
    if (!state) {
      socket.close(4404, "session not found");
      return;
    }
    socket.send(JSON.stringify({ type: "ready", agent: { id: state.agent.id, name: state.agent.name } }));
    let audioChunks: Buffer[] = [];

    const send = (obj: unknown) => {
      if (socket.readyState === 1) socket.send(JSON.stringify(obj));
    };

    socket.on("message", async (raw: Buffer | string, isBinary: boolean) => {
      if (isBinary) {
        audioChunks.push(Buffer.isBuffer(raw) ? raw : Buffer.from(raw));
        return;
      }
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.type === "audio.start") {
        audioChunks = [];
        send({ type: "state", value: "listening" });
        return;
      }
      if (msg.type === "audio.end" || msg.type === "audio") {
        const audio = Buffer.concat(audioChunks);
        audioChunks = [];
        await handleAudio(socket, send, state, audio, msg.mime ?? req.headers["content-type"]?.toString().split(";")[0] ?? "audio/webm");
        return;
      }
      if (msg.type === "text") {
        await handleText(socket, send, state, String(msg.text ?? ""));
        return;
      }
      if (msg.type === "interrupt") {
        state.abort?.abort();
        send({ type: "state", value: "idle" });
        return;
      }
    });

    socket.on("close", () => {
      state.abort?.abort();
      sessions.delete(sid);
    });
  });
}

async function handleAudio(socket: WebSocket, send: (o: unknown) => void, state: SessionState, audio: Buffer, mime: string) {
  if (!audio.length) {
    send({ type: "error", message: "empty audio" });
    return;
  }
  try {
    if (!state.agent.asr) {
      send({ type: "error", message: "agent has no ASR provider configured" });
      return;
    }
    const cfg = { ...(state.agent.asr as any) } as any;
    const result = await openAiAsr.transcribe(cfg, new Uint8Array(audio), mime, { language: state.agent.asrLanguage, model: cfg.defaultModel });
    send({ type: "asr.final", text: result.text });
    await handleText(socket, send, state, result.text);
  } catch (error) {
    send({ type: "error", message: `asr_failed: ${(error as Error).message}` });
    send({ type: "state", value: "idle" });
  }
}

async function handleText(socket: WebSocket, send: (o: unknown) => void, state: SessionState, text: string) {
  if (!text.trim()) return;
  const agent = state.agent;
  if (!agent.llm) {
    send({ type: "error", message: "agent has no LLM provider configured" });
    return;
  }
  state.abort?.abort();
  const abort = new AbortController();
  state.abort = abort;
  send({ type: "state", value: "thinking" });
  let hits: any[] = [];
  try {
    hits = await retrieve(agent, text);
  } catch (error) {
    send({ type: "error", message: `retrieval_failed: ${(error as Error).message}` });
  }
  const messages = buildMessages(agent, hits, state.history, text);
  state.history.push({ role: "user", content: text });
  let full = "";
  let reasoning = "";
  try {
    for await (const ev of answerStream(agent, messages, abort.signal)) {
      if (abort.signal.aborted) break;
      if (ev.type === "reasoning" && ev.text) {
        reasoning += ev.text;
        send({ type: "llm.reasoning", text: ev.text });
        send({ type: "state", value: "thinking" });
      } else if (ev.type === "delta" && ev.text) {
        full += ev.text;
        send({ type: "llm.delta", text: ev.text });
        send({ type: "state", value: "speaking" });
      } else if (ev.type === "audio" && ev.audio) {
        if (socket.readyState === 1) socket.send(ev.audio.data);
        send({ type: "tts.end", mime: ev.audio.mime, text: ev.text });
      }
    }
  } catch (error) {
    if (!abort.signal.aborted) send({ type: "error", message: `llm_failed: ${(error as Error).message}` });
  }
  if (full) state.history.push({ role: "assistant", content: full });
  send({ type: "llm.done", text: full, reasoning, citations: hits.map((h) => ({ docName: h.docName, ord: h.ord })) });
  if (!abort.signal.aborted) send({ type: "state", value: "idle" });
}
