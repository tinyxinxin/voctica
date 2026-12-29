# Digital Human Studio

**Self-hosted, open-source digital human platform: configure knowledge bases, agents, avatar videos and TTS/ASR providers in an admin console, then embed a talking avatar in any web page with one script tag.**

It is built around two pre-recorded, same-size videos of one person in front of a green or blue screen — an **idle loop** and a **talking loop**. The browser SDK keys out the background in real time with WebGL2 and switches between the two clips while TTS audio is actually playing. No GPU, no Python, no model weights required.

```
┌────────────── Admin console ──────────────┐        ┌───────────── Browser SDK ─────────────┐
│ agents · knowledge bases · avatars        │        │ mic → ASR → agent → TTS → speaker     │
│ LLM / TTS / ASR providers · embed keys    │        │ WebGL2 chroma key + idle/talking video│
└───────────────────┬───────────────────────┘        └───────────────────┬───────────────────────┘
                    │ REST + WebSocket                                  │
                    └──────────────── Fastify server ───────────────────┘
                          SQLite · encrypted secrets · provider proxy
```

## Features

- **Admin console** — manage models, voice providers, knowledge bases, avatar videos and agents (name, prompt, linked knowledge bases, LLM, avatar, voice) without touching code.
- **LLM providers** — any OpenAI-compatible endpoint, cloud or local: OpenAI, DeepSeek, DashScope (Qwen), Moonshot/Kimi, Zhipu, SiliconFlow, Volcengine Ark, OpenRouter, Ollama, vLLM, LM Studio. Connection test and model listing built in.
- **Voice providers** — TTS: OpenAI-compatible `/audio/speech`, Edge TTS (free), local HTTP adapters, browser `speechSynthesis`. ASR: OpenAI Whisper-compatible `/audio/transcriptions`, local HTTP adapters, browser `SpeechRecognition`.
- **Knowledge bases (RAG)** — upload PDF / DOCX / Markdown / TXT / HTML or paste text, automatic chunking and embeddings, retrieval test page, citations.
- **Avatars** — upload an idle clip and a talking clip; both must have the same resolution (enforced) and a green/blue background. Videos are transcoded to browser-friendly H.264 MP4, a cover is generated, and the background colour can be adjusted.
- **Browser SDK** — one `<script>` tag or a standalone `/embed/<key>` page. Real-time chroma key, idle/talking cross-fade, hold-to-talk microphone, streaming text + sentence-level TTS playback, captions, interrupt (barge-in), reconnect.
- **Embed security** — per-agent keys, optional origin allowlist, rate limits, keys never exposed to the browser, provider secrets encrypted at rest (AES-256-GCM).
- **Self-hosted** — one Node process, SQLite, files on disk; Docker Compose included. No telemetry.

## Quick start (Docker)

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
cp .env.example .env      # set DHS_MASTER_KEY and change the admin password
docker compose up -d --build
# open http://localhost:3000  (log in with DHS_ADMIN_USERNAME / DHS_ADMIN_PASSWORD)
```

HTTPS is required for microphone access on any non-localhost host. Put a reverse proxy (Caddy, Nginx) in front in production.

### Run from source

Requirements: Node.js >= 22, pnpm >= 10, `ffmpeg` and `ffprobe` on PATH (PDF extraction uses `pdftotext`, DOCX uses `unzip` when available).

```bash
pnpm install
pnpm --filter @dhs/shared build
pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build
pnpm --filter @dhs/web build
pnpm --filter @dhs/server build
pnpm --filter @dhs/server start
```

Development: `pnpm --filter @dhs/server dev` (port 3000) and `pnpm --filter @dhs/web dev` (port 5173, proxies `/api`).

## Configure an agent in 5 minutes

1. **Models** → add an LLM provider (pick a preset or paste a base URL), optionally add an embedding model for RAG. Press *Test connection*.
2. **Voice** → add a TTS provider (e.g. Edge TTS for a free start) and an ASR provider (e.g. Whisper-compatible).
3. **Avatars** → create an avatar, upload `idle.mp4` and `talking.mp4` (same width × height, green/blue screen), optionally upload a cover.
4. **Knowledge bases** → create a base, pick the embedding provider/model, upload documents, try a query on the retrieval test page.
5. **Agents** → create an agent, choose LLM, model, system prompt, linked knowledge bases, avatar, TTS/ASR, greeting; save and publish; generate an embed key.

### Embed it

```html
<script src="https://your-host/sdk/dhs.iife.js"></script>
<script>
  const dh = new DigitalHuman({ agentKey: "dhs_...", baseUrl: "https://your-host" });
  dh.start();
</script>
```

Or open the standalone page: `https://your-host/embed/<agentKey>`.

## Avatar video guide (important)

- **Two clips, same resolution**: `idle` (looping, calm pose) and `talking` (looping, speaking pose). The server rejects uploads whose width/height differ from the other clip.
- **Green or blue screen behind the person**, evenly lit, no shadows on the backdrop; avoid green clothing.
- Record both clips on the **same tripod/camera position**; first frames should match so the cross-fade is invisible.
- Recommended: 1080×1920 (9:16) or 1080×1080, 25–30 fps, H.264 MP4, 10–30 s each; keep files under the 100 MB limit.
- The background colour can be set per avatar (default green `#00B140`).

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `DHS_MASTER_KEY` | dev value | **Set this.** Encrypts provider credentials at rest. Changing it invalidates stored credentials. |
| `DHS_ADMIN_USERNAME` / `DHS_ADMIN_PASSWORD` | `admin` / `admin12345` | Bootstrap admin account, created only when the user table is empty. Change the password after first login (`POST /api/auth/change-password`). |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Server listen address. |
| `DHS_DATA_DIR` / `DHS_DB_PATH` | `./data` / `./data/dhs.sqlite` | Media, SDK files and SQLite location. |
| `DHS_ALLOW_PRIVATE_PROVIDERS` | `true` | Allow provider URLs on private networks (needed for Ollama/vLLM/local TTS). Set `false` for strictly public endpoints. Cloud metadata addresses are always blocked. |
| `DHS_PUBLIC_URL` | empty | Base URL used in generated embed snippets. |
| `LOG_LEVEL` | `info` | pino log level. |

## Project layout

```text
digital-human-studio/
├── apps/
│   ├── server/          # Fastify API, WebSocket sessions, RAG, media pipeline, embed page
│   │   ├── public/      # embed.html, sdk/ (copied from packages/sdk/dist at build)
│   │   └── src/
│   │       ├── routes/  # llm, voice, knowledge, avatar, agent, runtime
│   │       ├── runtime-core.ts  # agent loading, retrieval, prompt building, TTS streaming
│   │       └── extract.ts       # PDF/DOCX/HTML/Markdown text extraction
│   └── web/             # React admin console
├── packages/
│   ├── core/            # crypto, SQLite schema, provider adapters, chunking, retrieval
│   ├── shared/          # presets and constants
│   └── sdk/             # browser SDK: WebGL2 chroma key, avatar player, WebSocket client
├── docs/                # architecture, provider guide, security notes
├── Dockerfile / docker-compose.yml
└── .github/workflows/ci.yml
```

## API sketch

Admin (session cookie): `/api/auth/login`, `/api/llm-providers`, `/api/voice-providers`, `/api/knowledge-bases`, `/api/avatars`, `/api/agents` (plus `/:id/publish`, `/:id/keys`, `/:id/test-chat`).

Runtime (agent key): `POST /api/v1/session` → `{ sessionId, wsPath, agent }`, then a WebSocket at that path with JSON control frames (`state`, `asr.final`, `llm.delta`, `tts.end`, `llm.done`, `error`) plus binary TTS audio frames. SDK sends `text`, `audio.start` / binary audio / `audio.end`, and `interrupt`.

## Security notes

- Provider API keys are encrypted with AES-256-GCM using `DHS_MASTER_KEY` and returned only masked (`****abcd`).
- The browser never receives provider credentials; all model/voice calls are proxied by the server.
- Agent embed keys are stored hashed, can be restricted to origins and rate-limited, and can be deleted at any time.
- Uploads: size-limited, MIME-sniffed, stored under UUID names; media is served from `/media/` without directory listing.
- Configure HTTPS in production; `Secure` cookies are enabled when `NODE_ENV=production`.
- A detailed threat model lives in [SECURITY.md](SECURITY.md).

## Known limitations (v0.1)

- Text extraction for PDF relies on `pdftotext` (poppler) or a small fallback; DOCX requires `unzip`. Convert tricky documents to Markdown.
- ASR is batch per utterance (record → upload → transcribe) in v0.1; streaming partials arrive in v0.2.
- Vector search is cosine over JSON embeddings in SQLite (fine for thousands of chunks; `sqlite-vec`/pgvector planned).
- Only Chromium-family browsers are fully tested. Firefox works with cloud ASR/TTS; Safari needs manual verification for AudioWorklet and WebGL2.
- One admin role only.

## License

Apache-2.0. See [LICENSE](LICENSE).
