<p align="center">
  <img src="./docs/public/images/banner.svg" alt="Digital Human Studio – self-hosted digital human platform" width="900">
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick Start</strong></a>
  &nbsp; · &nbsp;
  <a href="#key-features"><strong>Features</strong></a>
  &nbsp; · &nbsp;
  <a href="#configure-an-agent-in-5-minutes"><strong>Documentation</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/architecture.md"><strong>Architecture</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/providers.md"><strong>Providers</strong></a>
</p>

<p align="center">
  <a href="https://github.com/tinyxinxin/digital-human-studio/releases/latest"><img src="https://img.shields.io/github/v/release/tinyxinxin/digital-human-studio?color=38bdf8" alt="Release"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-22+-blue.svg" alt="Node"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5+-3178c6.svg" alt="TypeScript"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-green.svg" alt="License"></a>
  <a href="./SECURITY.md"><img src="https://img.shields.io/badge/security-policy-blue.svg" alt="Security"></a>
</p>

---

<p align="center">The open-source, self-hosted platform for building digital humans. Upload two green-screen videos of one person, connect any LLM, TTS and ASR provider, embed a talking avatar anywhere with a single script tag.</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README_zh-CN.md">简体中文</a> ·
  <a href="./README_ja.md">日本語</a> ·
  <a href="./README_de.md">Deutsch</a> ·
  <a href="./README_fr.md">Français</a>
</p>

<p align="center">
  <img src="./docs/public/images/dashboard.png" alt="Digital Human Studio admin console — agent configuration">
</p>

## Key Features

1. 💯 **Free & Open Source.** Apache-2.0, self-hosted, no telemetry.
2. 🛡️ **Own your data.** SQLite + local files; provider API keys encrypted at rest; the browser never touches a provider credential.
3. 🎬 **Voice-driven avatar from two clips.** An `idle` loop and a `talking` loop — same resolution, green or blue background — with a real-time WebGL2 chroma key and an invisible cross-fade when TTS starts and stops.
4. 🧠 **Any LLM.** OpenAI, DeepSeek, DashScope (Qwen), Moonshot, Zhipu, SiliconFlow, Volcengine Ark, OpenRouter, Ollama, vLLM, LM Studio — anything OpenAI-compatible.
5. 🗣️ **Any voice.** TTS: OpenAI-compatible, Edge TTS (free), local HTTP, browser `speechSynthesis`. ASR: OpenAI Whisper-compatible, local HTTP, browser `SpeechRecognition`.
6. 📚 **Knowledge base with citations.** Upload PDF / DOCX / Markdown / TXT / HTML, auto-chunk and embed, test retrieval, and cite sources in answers.
7. 🧩 **Agents without a workflow editor.** Configure model, prompt, knowledge bases, avatar and voice; publish and copy an embed snippet. Nothing else to wire up.
8. 🌐 **One-line embed.** `<script src=".../sdk/dhs.iife.js">` on any page, or open the standalone page `/embed/<agentKey>`.
9. 🐳 **Docker-ready.** `docker compose up` and go; no GPU, no Python, no model weights.

## Quick Start

### Docker Deployment (recommended)

macOS / Linux / Windows (Docker Desktop):

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
cp .env.example .env       # set DHS_MASTER_KEY and change the admin password
docker compose up -d --build
# open http://localhost:3000 (login with DHS_ADMIN_USERNAME / DHS_ADMIN_PASSWORD)
```

> HTTPS is required for microphone access on any non-localhost host. Put a reverse proxy (Caddy, Nginx) in front in production.

### Source Deployment

Requirements: Node.js >= 22, pnpm >= 10, `ffmpeg` and `ffprobe` on PATH.

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm --filter @dhs/server start
```

Development: `pnpm --filter @dhs/server dev` (port 3000) and `pnpm --filter @dhs/web dev` (port 5173, proxies `/api`).

**More deployment notes**

Docker builds run `pnpm --filter @dhs/sdk build` which copies the browser bundle into `apps/server/public/sdk/`. PDF extraction uses `pdftotext` (poppler) and DOCX uses `unzip` when available — both are installed in the Docker image. On bare metal, install `ffmpeg`, `poppler-utils` (or `poppler`) and `unzip` for the full feature set.

## Configure an agent in 5 minutes

1. **Models** → add an LLM provider (pick a preset or paste a base URL); optionally add an embedding provider for RAG. Press *Test connection*.
2. **Voice** → add a TTS provider (Edge TTS is free to start) and an ASR provider (e.g. a Whisper-compatible endpoint).
3. **Avatars** → create an avatar, upload `idle.mp4` and `talking.mp4` — **same width × height**, green or blue screen — and optionally a cover image.
4. **Knowledge bases** → create a base, pick the embedding provider/model, upload documents, try a query on the retrieval test page.
5. **Agents** → create an agent, choose LLM, model, system prompt, linked knowledge bases, avatar, TTS/ASR and greeting; save and publish; generate an embed key.

### Embed it

```html
<script src="https://your-host/sdk/dhs.iife.js"></script>
<script>
  const dh = new DigitalHuman.DigitalHuman({ agentKey: "dhs_...", baseUrl: "https://your-host" });
  dh.start();
</script>
```

Or open the standalone page: `https://your-host/embed/<agentKey>`.

### Avatar video guide (important)

- **Two clips, same resolution**: `idle` (looping, calm pose) and `talking` (looping, speaking pose). Uploads whose width/height differs from the other clip are rejected.
- **Green or blue screen behind the person**, evenly lit, no shadows on the backdrop; avoid green clothing. Default key colour `#00B140` (green); blue `#0047BB` is also fine.
- Record both clips on the **same tripod / camera position**; first frames should match so the cross-fade is invisible.
- Recommended: 1080×1920 (9:16) or 1080×1080, 25–30 fps, H.264 MP4, 10–30 s each, under 100 MB.
- Threshold / feather / despill can be tuned per avatar in the admin preview.

## Supported LLM & Embedding Services

| Service | Type |
|---|---|
| OpenAI and compatible endpoints | LLM + Embedding |
| DeepSeek | LLM |
| Alibaba Cloud DashScope (Qwen) | LLM + Embedding |
| Moonshot / Kimi | LLM |
| Zhipu GLM | LLM |
| SiliconFlow | LLM + Embedding |
| Volcengine Ark | LLM |
| OpenRouter | LLM |
| Ollama (self-hosted) | LLM + Embedding |
| vLLM / LM Studio / LocalAI (self-hosted) | LLM + Embedding |

## Supported TTS & ASR Services

| Service | Type |
|---|---|
| OpenAI-compatible `/audio/speech` | Text-to-Speech |
| Edge TTS (free) | Text-to-Speech |
| Local HTTP TTS bridge (`POST /tts`) | Text-to-Speech |
| Browser `speechSynthesis` | Text-to-Speech (client) |
| OpenAI Whisper-compatible `/audio/transcriptions` | Speech-to-Text |
| Local HTTP ASR bridge (`POST /asr`) | Speech-to-Text |
| Browser `SpeechRecognition` | Speech-to-Text (client) |

> The local HTTP bridges let you wrap CosyVoice, GPT-SoVITS, FishSpeech, FunASR, SenseVoice, whisper.cpp or sherpa-onnx behind a tiny server without touching the core.

## Architecture at a glance

```text
┌────────────── Admin console ──────────────┐        ┌───────────── Browser SDK ─────────────┐
│ agents · knowledge bases · avatars        │        │ mic → ASR → agent → TTS → speaker     │
│ LLM / TTS / ASR providers · embed keys    │        │ WebGL2 chroma key + idle/talking video│
└───────────────────┬───────────────────────┘        └───────────────────┬───────────────────────┘
                    │ REST + WebSocket                                  │
                    └──────────────── Fastify server ───────────────────┘
                          SQLite · encrypted secrets · provider proxy
```

See [docs/architecture.md](./docs/architecture.md) for the full request flow, session protocol and rendering pipeline.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `DHS_MASTER_KEY` | dev value | **Set this.** Encrypts provider credentials at rest; changing it invalidates stored credentials. |
| `DHS_ADMIN_USERNAME` / `DHS_ADMIN_PASSWORD` | `admin` / `admin12345` | Bootstrap admin, created only when the user table is empty. |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Server listen address. |
| `DHS_DATA_DIR` / `DHS_DB_PATH` | `./data` / `./data/dhs.sqlite` | Media, SDK files and SQLite location. |
| `DHS_ALLOW_PRIVATE_PROVIDERS` | `true` | Allow provider URLs on private networks (Ollama/vLLM/local TTS). Cloud metadata hosts are always blocked. |
| `DHS_PUBLIC_URL` | empty | Base URL used in generated embed snippets. |
| `LOG_LEVEL` | `info` | pino log level. |

## Known limitations (v0.1)

- PDF extraction relies on `pdftotext` (poppler) or a small fallback; DOCX requires `unzip`. Convert tricky documents to Markdown.
- ASR is batch per utterance (record → upload → transcribe); streaming partials arrive in v0.2.
- Vector search is cosine over JSON embeddings in SQLite — fine for thousands of chunks; `sqlite-vec` / pgvector planned.
- Fully tested on Chromium-family browsers. Firefox works with cloud ASR/TTS; Safari needs manual verification for AudioWorklet and WebGL2.
- Single admin role; no audit log yet.

## Security notes

- Provider API keys are encrypted with AES-256-GCM using `DHS_MASTER_KEY` and returned only masked (`****abcd`).
- The browser never receives provider credentials; all model/voice calls are proxied by the server.
- Agent embed keys are stored hashed, can be restricted to origins and rate-limited, and can be deleted at any time.
- Uploads are size-limited, MIME-sniffed and stored under UUID names; media is served from `/media/` without directory listing.
- Configure HTTPS in production; `Secure` cookies are enabled when `NODE_ENV=production`.
- A detailed threat model lives in [SECURITY.md](./SECURITY.md).

## API sketch

Admin (session cookie): `/api/auth/login`, `/api/llm-providers`, `/api/voice-providers`, `/api/knowledge-bases`, `/api/avatars`, `/api/agents` (plus `/:id/publish`, `/:id/keys`, `/:id/test-chat`).

Runtime (agent key): `POST /api/v1/session` → `{ sessionId, wsPath, agent }`, then a WebSocket at that path with JSON control frames (`state`, `asr.final`, `llm.delta`, `tts.end`, `llm.done`, `error`) plus binary TTS audio frames. The SDK sends `text`, `audio.start` / binary audio / `audio.end`, and `interrupt`.

## ❤️ Contributing

Issues and Pull Requests are always welcome! The fastest way to help is to try it end to end and report where the voice loop, chroma key or admin flow breaks.

### Good first contributions

- **New provider adapters** — add a file under `packages/core/src/providers/` and register it in the preset lists in `packages/shared`.
- **Demo green-screen assets** — short, permissively licensed clips for `examples/`.
- **Docs** — avatar recording tips, troubleshooting for browsers, deployment recipes.
- **Bug reports** — browser/OS, what you clicked, what you expected, console output.

### Development Environment

```bash
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm test
```

- One concern per PR; add or update a test for logic changes.
- Never commit real API keys or private recordings.
- Media/asset contributions must include the license and consent for the person shown.

## 🌍 Community

- GitHub Issues: bug reports, feature requests, questions.
- GitHub Discussions: show your digital human, share avatar recording tips.
- Security: open a private advisory (Repository → Security) rather than a public issue.

## ❤️ Special Thanks

Thanks to everyone who tries it, opens issues, records demo clips and sends PRs — every report makes the avatar loop a little smoother.

<br>

## ⭐ Star History

> [!TIP]
> If this project is useful to you, or if you're curious where it goes next, please give it a Star. It's the driving force behind maintaining this open-source project <3

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=tinyxinxin/digital-human-studio&type=Date)](https://star-history.com/#tinyxinxin/digital-human-studio&Date)

</div>

<div align="center">

_No GPU. No Python. Just two clips and a script tag._

</div>
