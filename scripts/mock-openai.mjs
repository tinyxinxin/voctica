// Local OpenAI-compatible mock used by the automated test gate (no external network needed).
import http from "node:http";

const port = Number(process.env.MOCK_PORT ?? 4010);
const log = [];

function sse(res, chunks) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  for (const c of chunks) res.write(`data: ${JSON.stringify(c)}\n\n`);
  res.write("data: [DONE]\n\n");
  res.end();
}

const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks).toString("utf8");
  log.push({ method: req.method, url: req.url });

  if (req.url === "/v1/chat/completions") {
    const parsed = JSON.parse(body || "{}");
    const last = parsed.messages?.[parsed.messages.length - 1]?.content ?? "";
    const thinking = parsed.enable_thinking === true;
    const out = [];
    if (thinking) {
      for (const part of ["我先想一下。", "用户在问：", String(last).slice(0, 30), "，应该根据资料回答。"]) {
        out.push({ choices: [{ delta: { reasoning_content: part } }] });
      }
    }
    for (const part of ["这是模拟回答：", String(last).slice(0, 20), "。", "退款请提供订单号。"]) {
      out.push({ choices: [{ delta: { content: part } }] });
    }
    out.push({ choices: [{ delta: {}, finish_reason: "stop" }] });
    return sse(res, out);
  }
  if (req.url === "/v1/embeddings") {
    const parsed = JSON.parse(body || "{}");
    const inputs = Array.isArray(parsed.input) ? parsed.input : [parsed.input];
    // Deterministic bag-of-characters embedding: texts that share characters get a
    // meaningful positive cosine similarity (like a real embedding for the gate).
    const embed = (text) => {
      const v = new Array(32).fill(0);
      for (const ch of String(text)) v[ch.codePointAt(0) % 32] += 1;
      const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
      return v.map((x) => x / norm);
    };
    const data = inputs.map((t, i) => ({ index: i, embedding: embed(t) }));
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ data }));
  }
  if (req.url === "/v1/audio/speech") {
    const sampleRate = 16000;
    const n = Math.floor(sampleRate * 0.25);
    const buf = Buffer.alloc(44 + n * 2);
    buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
    buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
    res.writeHead(200, { "content-type": "audio/wav" });
    return res.end(buf);
  }
  if (req.url === "/v1/audio/transcriptions") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ text: "这是语音识别的测试文本" }));
  }
  if (req.url === "/v1/models") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ data: [{ id: "mock-chat" }, { id: "mock-embed" }] }));
  }
  res.writeHead(404).end("not found");
});
server.listen(port, "127.0.0.1", () => console.log(`mock openai on ${port}`));
