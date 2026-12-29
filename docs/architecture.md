# Architecture

## Processes

| Piece | Location | Responsibility |
|---|---|---|
| `@voctica/server` | `apps/server` | Fastify HTTP API, session WebSocket, static admin/SDK/embed pages, media storage |
| `@voctica/web` | `apps/web` | React admin console (static build served by the server at `/`) |
| `@voctica/core` | `packages/core` | Domain logic: crypto, SQLite schema, provider adapters, chunking, retrieval, prompt building |
| `@voctica/shared` | `packages/shared` | Provider presets and constants |
| `@voctica/sdk` | `packages/sdk` | Browser SDK: WebGL2 chroma key, avatar player, audio queue, WebSocket client |

## Request flow

```
Admin SPA ──REST──▶ Fastify ──▶ SQLite
                       └──────▶ provider adapters ──▶ cloud / local LLM, TTS, ASR, embeddings

Embed page (SDK) ──POST /api/v1/session──▶ Fastify (validates agent key + origin)
               ◀──wsPath, agent public config──
               ──WebSocket──▶ Fastify runtime
                                 ├─ binary audio ─▶ ASR provider ─▶ text
                                 ├─ retrieve() from linked knowledge bases (embeddings + cosine)
                                 ├─ buildMessages() + LLM provider (SSE stream)
                                 └─ splitSentences() ─▶ TTS provider per sentence
               ◀── state / asr.final / llm.delta / binary audio / tts.end / llm.done / error
```

## Video pipeline

- Upload: `POST /api/avatars/:id/assets` multipart (`kind=idle|talking|cover`, `file`).
- `ffprobe` reads resolution/fps/codec/duration; `ffmpeg` transcodes to H.264 `yuv420p` with `faststart` and no audio track.
- `idle` and `talking` must have identical width × height; otherwise the upload is rejected with a 422 and the reason.
- Media is stored under `data/media/avatars/<id>/<kind>-<random>.mp4` and served from `/media/...`.

## SDK rendering

1. `AvatarPlayer` creates two `<video>` elements (muted, loop, inline, auto-preload), both playing; opacity cross-fade switches between them.
2. `ChromaKeyRenderer` draws whichever video is speaking to a WebGL2 canvas using a fragment shader: RGB→YCbCr, chroma distance to the key colour, `smoothstep(threshold, threshold+feather, d)` for alpha, and a luma-based despill. Falls back to Canvas2D keying when WebGL2 is missing.
3. `AudioQueue` decodes TTS MP3/WAV chunks with Web Audio and plays them in order; it reports `playing` when the first buffer actually starts, and the SDK uses that signal to call `avatar.setSpeaking(true/false)`.
4. When the queue drains (plus a short 150 ms grace period) the video switches back to idle.

## Session protocol

Client → server (JSON): `{type:"audio.start"}`, binary audio frames, `{type:"audio.end"}`, `{type:"text", text}`, `{type:"interrupt"}`.
Server → client (JSON): `{type:"ready"}`, `{type:"state", value}`, `{type:"asr.final", text}`, `{type:"llm.delta", text}`, `{type:"tts.end", mime}`, `{type:"llm.done", text, citations}`, `{type:"error", message}`; binary frames are TTS audio.

## Data model

See `apps/server/src/../../packages/core/src/db.ts` (tables: users, settings, llm_providers, voice_providers, voices, avatars, avatar_assets, knowledge_bases, documents, chunks, agents, agent_keys).

## Secrets

`VOCTICA_MASTER_KEY` → SHA-256 → AES-256-GCM key. Stored value format `v1:<iv>:<tag>:<ciphertext>`. API responses never include plaintext keys; list endpoints return `****abcd`.
