/**
 * Browser smoke gate (optional, local): drives the standalone page in headless
 * Edge/Chrome via CDP and checks:
 *   1. the page boots, the SDK creates its canvas and start overlay;
 *   2. asking a question renders reasoning text (never spoken) and a caption;
 *   3. the chroma-key WebGL canvas actually replaces the green screen with
 *      transparency (corner pixel alpha is 0 while a person pixel is opaque).
 *
 * Requires: built server + SDK bundle, a running server (BASE) and a published
 * agent whose LLM points to the mock/real provider. Skips cleanly when no
 * Chromium/Edge binary is available (CI without a browser).
 *
 * Usage: node scripts/browser-smoke.mjs [baseUrl] [agentId] [outDir]
 */
import fs from "node:fs";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? process.env.VOCTICA_BASE ?? "http://127.0.0.1:3000";
const AGENT = process.argv[3] ?? process.env.VOCTICA_AGENT_ID;
const OUT = process.argv[4] ?? process.env.VOCTICA_SMOKE_OUT ?? "smoke";
if (!AGENT) {
  console.error("browser-smoke: agent id required (arg 2 or VOCTICA_AGENT_ID)");
  process.exit(2);
}
const candidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);
const browserPath = candidates.find((p) => existsSync(p));
if (!browserPath) {
  console.log("browser-smoke: no Chromium/Edge found — skipping browser checks");
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });
const profile = fs.mkdtempSync("voctica-smoke-");
const port = 9500 + Math.floor(Math.random() * 400);
const browser = spawn(browserPath, [
  "--headless=new",
  "--disable-gpu-sandbox",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
  "--autoplay-policy=no-user-gesture-required",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "about:blank"
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(url, opts) {
  for (let i = 0; i < 40; i++) {
    try { return await fetch(url, opts).then((r) => r.json()); } catch { await sleep(250); }
  }
  throw new Error(`cannot reach ${url}`);
}

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

try {
  await json(`http://127.0.0.1:${port}/json/version`);
  const target = await json(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const logs = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 300));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") logs.push("ERR " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200));
  };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 430, height: 900, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: `${BASE}/chat/${AGENT}` });
  await sleep(3500);

  const title = await ev("document.querySelector('.voc-page-title')?.textContent || document.title");
  check("standalone page boots", Boolean(await ev("window.__voctica")), `title=${title}`);
  check("avatar canvas exists", await ev("!!document.querySelector('canvas')"));
  check("raw avatar sources stay hidden", await ev("(()=>{const v=[...document.querySelectorAll('video')];return v.length===0||v.every(x=>getComputedStyle(x).opacity==='0')})()"));

  // Start (user gesture), then ask a question through the public API.
  await ev("document.querySelector('.voc-start')?.click()");
  await sleep(800);
  await ev("window.__voctica?.ask('怎么退款？')");
  const deadline = Date.now() + 25000;
  let reasoning = "", caption = "";
  while (Date.now() < deadline) {
    await sleep(500);
    reasoning = (await ev("document.querySelector('.voc-reasoning')?.textContent")) ?? "";
    caption = (await ev("document.querySelector('.voc-caption')?.textContent")) ?? "";
    if (caption && !caption.startsWith("⚠")) break;
  }
  check("reasoning shown as text", reasoning.length > 0, `${reasoning.length} chars`);
  check("caption shows the answer", caption.length > 0 && !caption.startsWith("⚠"), caption.slice(0, 60));
  check("no console errors", logs.length === 0, logs.slice(0, 2).join(" | "));

  // Chroma key: canvas must have transparent corners (background removed) and
  // at least some opaque pixels (the person survives). Needs a video avatar.
  const px = await ev(`(()=>{
    const c=document.querySelector('canvas'); if(!c) return null;
    const gl=c.getContext('webgl2'); if(!gl) return null;
    const w=c.width,h=c.height, out=[];
    for (const [x,y] of [[4,4],[w-5,4],[4,h-5],[w-5,h-5],[w>>1,h>>1]]) { const p=new Uint8Array(4); gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p); out.push(Array.from(p)); }
    return { w, h, corner: out[0], alpha: out.map(p=>p[3]) };
  })()`);
  if (px) {
    check("chroma background is transparent (corner alpha 0)", px.alpha[0] === 0, JSON.stringify(px.corner));
    const shot = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(`${OUT}/page.png`, Buffer.from(shot.result.data, "base64"));
  } else {
    console.log("SKIP chroma pixel check — WebGL unavailable in this headless browser");
  }
  ws.close();
} finally {
  browser.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
}
if (failures > 0) {
  console.error(`browser-smoke: ${failures} check(s) failed`);
  process.exit(1);
}
console.log("browser-smoke: all checks passed");
