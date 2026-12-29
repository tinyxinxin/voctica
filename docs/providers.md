# Writing a provider adapter

All provider adapters live in `packages/core/src/providers/` and implement one of the interfaces in `types.ts`.

## LLM

```ts
const myProvider: LlmProvider = {
  async *chat(cfg, req) { /* yield {content} deltas, end with {content:"", done:true} */ },
  async test(cfg) { return { ok: true, latencyMs: 123, models: ["..."] }; },
  async listModels(cfg) { return ["..."]; }
};
```

Register it where rows are converted to configs (`apps/server/src/routes/runtime-core.ts` `loadRuntimeAgent`) if the vendor needs custom headers/auth.

## Embedding

```ts
export const myEmbedding = {
  async embed(cfg, texts, model) { return texts.map((t) => [/* numbers */]); }
};
```

## TTS

```ts
const myTts: TtsProvider = {
  async synthesize(cfg, req) { return { data: new Uint8Array(), mime: "audio/mpeg" }; },
  async voices(cfg) { return [{ id: "voice-1", name: "Voice 1", language: "zh-CN" }]; }
};
```

`synthesize` is called once per sentence; it may return MP3, WAV or Opus. The SDK's `AudioQueue` decodes with Web Audio, so any browser-supported codec is fine.

## ASR

```ts
const myAsr: AsrProvider = {
  async transcribe(cfg, audio, mime, opts) { return { text: "..." }; }
};
```

v0.1 transcribes one recorded utterance per request (record → upload → text). Streaming ASR will be added as `openStream()` in v0.2.

## Local HTTP adapters

`vendor: "local-http"` expects:

- TTS: `POST {baseUrl}/tts` JSON `{text, voice, speed}` → audio bytes.
- ASR: `POST {baseUrl}/asr` multipart `file` → `{text}`.

These make it easy to wrap CosyVoice, GPT-SoVITS, FunASR, SenseVoice, whisper.cpp or sherpa-onnx behind a tiny HTTP bridge.

## Tests

Add a test in `packages/core/test/` that mocks `fetch` and asserts request shape and response parsing.
