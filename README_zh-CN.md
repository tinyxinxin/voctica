<p align="center">
  <img src="./docs/public/images/banner.svg" alt="Voctica – 自托管数字人平台" width="900">
</p>

<p align="center">
  <a href="#快速开始"><strong>快速开始</strong></a>
  &nbsp; · &nbsp;
  <a href="#核心特性"><strong>特性</strong></a>
  &nbsp; · &nbsp;
  <a href="#5-分钟配置一个智能体"><strong>文档</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/architecture.md"><strong>架构</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/providers.md"><strong>供应商接入</strong></a>
</p>

<p align="center">
  <a href="https://github.com/tinyxinxin/voctica/releases/latest"><img src="https://img.shields.io/github/v/release/tinyxinxin/voctica?color=38bdf8" alt="Release"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-22+-blue.svg" alt="Node"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5+-3178c6.svg" alt="TypeScript"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-green.svg" alt="License"></a>
  <a href="./SECURITY.md"><img src="https://img.shields.io/badge/security-policy-blue.svg" alt="Security"></a>
</p>

---

<p align="center">开源、自托管的数字人平台。上传同一个人的两段绿幕视频，接入任意大模型与 TTS / ASR，一行脚本即可在任意网页嵌入会说话的数字人。</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README_zh-CN.md">简体中文</a> ·
  <a href="./README_ja.md">日本語</a> ·
  <a href="./README_de.md">Deutsch</a> ·
  <a href="./README_fr.md">Français</a>
</p>

<p align="center">
  <img src="./docs/public/images/dashboard.png" alt="Voctica管理后台 — 智能体配置">
</p>

## 核心特性

1. 💯 **免费开源。** Apache-2.0，自托管，无遥测。
2. 🛡️ **数据自有。** SQLite + 本地文件；供应商 API Key 加密存储；浏览器永远接触不到供应商凭据。
3. 🎬 **两段素材驱动的形象。** 一段 `idle`（静止）加一段 `talking`（说话）——同分辨率、绿幕或蓝幕——浏览器 WebGL2 实时抠像，TTS 开始/结束时交叉淡入淡出切换。
4. 🧠 **任意大模型。** OpenAI、DeepSeek、通义千问（DashScope）、Moonshot、智谱、SiliconFlow、火山方舟、OpenRouter、Ollama、vLLM、LM Studio——一切 OpenAI 兼容端点。
5. 🗣️ **任意语音。** TTS：OpenAI 兼容、Edge TTS（免费）、本地 HTTP、浏览器 `speechSynthesis`。ASR：OpenAI Whisper 兼容、本地 HTTP、浏览器 `SpeechRecognition`。
6. 📚 **带引用的知识库。** 上传 PDF / DOCX / Markdown / TXT / HTML，自动分块与向量化，检索测试，回答标注来源。
7. 🧩 **不配工作流的智能体。** 配置模型、提示词、知识库、形象与声音，发布后复制嵌入代码即可，没有别的要接。
8. 🌐 **一行嵌入。** 任意页面加 `<script src=".../sdk/voctica.iife.js">`，或直接打开独立页面 `/embed/<agentKey>`。
9. 🐳 **Docker 就绪。** `docker compose up` 即用；不需要 GPU、Python 或模型权重。

## 快速开始

### Docker 部署（推荐）

macOS / Linux / Windows（Docker Desktop）：

```bash
git clone https://github.com/tinyxinxin/voctica.git
cd voctica
cp .env.example .env       # 设置 VOCTICA_MASTER_KEY 并修改管理员密码
docker compose up -d --build
# 打开 http://localhost:3000（用 VOCTICA_ADMIN_USERNAME / VOCTICA_ADMIN_PASSWORD 登录）
```

> 在非 localhost 主机上，麦克风权限需要 HTTPS。生产环境请在前面加反向代理（Caddy、Nginx）。

### 源码部署

要求：Node.js >= 22、pnpm >= 10，`ffmpeg`、`ffprobe` 在 PATH 中。

```bash
git clone https://github.com/tinyxinxin/voctica.git
cd voctica
pnpm install
pnpm --filter @voctica/shared build && pnpm --filter @voctica/core build
pnpm --filter @voctica/sdk build && pnpm --filter @voctica/web build && pnpm --filter @voctica/server build
pnpm --filter @voctica/server start
```

开发：`pnpm --filter @voctica/server dev`（3000 端口）与 `pnpm --filter @voctica/web dev`（5173 端口，代理 `/api`）。

**更多部署说明**

Docker 构建会执行 `pnpm --filter @voctica/sdk build`，把浏览器包复制到 `apps/server/public/sdk/`。PDF 提取使用 `pdftotext`（poppler），DOCX 使用 `unzip`——镜像中已安装。裸机部署请安装 `ffmpeg`、`poppler-utils`（或 `poppler`）和 `unzip` 以获得完整功能。

## 5 分钟配置一个智能体

1. **大模型** → 新增 LLM 供应商（选预设或填 Base URL）；如需 RAG 再加一个 Embedding 供应商。点「测试连接」。
2. **语音** → 新增 TTS（Edge TTS 可免费起步）和 ASR（如 Whisper 兼容端点）。
3. **形象** → 新建形象，上传 `idle.mp4` 与 `talking.mp4`——**宽高完全一致**、绿幕或蓝幕——可选上传封面。
4. **知识库** → 新建知识库，选择 Embedding 供应商/模型，上传文档，在检索测试页试一次查询。
5. **智能体** → 新建智能体，选择 LLM、模型、System Prompt、关联知识库、形象、TTS/ASR、开场白；保存并发布；生成嵌入 Key。

### 嵌入

```html
<script src="https://your-host/sdk/voctica.iife.js"></script>
<script>
  const dh = new Voctica.Voctica({ agentKey: "voc_...", baseUrl: "https://your-host" });
  dh.start();
</script>
```

或者直接打开独立页面：`https://your-host/embed/<agentKey>`。

### 形象视频指南（重要）

- **两段素材，同分辨率**：`idle`（循环、静止姿态）与 `talking`（循环、说话姿态）。宽高不一致的上传会被拒绝。
- **人物背后是绿幕或蓝幕**，打光均匀、背景无阴影；避免穿绿色衣服。默认抠像色 `#00B140`（绿）；蓝色 `#0047BB` 也可以。
- 两段素材用**同一机位/三脚架**录制，首帧尽量对齐，交叉淡入淡出才看不出来。
- 推荐：1080×1920（9:16）或 1080×1080，25–30 fps，H.264 MP4，各 10–30 秒，小于 100 MB。
- 阈值 / 羽化 / 去溢色可在后台按形象调整。

## 支持的大模型与 Embedding 服务

| 服务 | 类型 |
|---|---|
| OpenAI 及兼容端点 | LLM + Embedding |
| DeepSeek | LLM |
| 阿里云 DashScope（通义千问） | LLM + Embedding |
| Moonshot / Kimi | LLM |
| 智谱 GLM | LLM |
| SiliconFlow | LLM + Embedding |
| 火山方舟 | LLM |
| OpenRouter | LLM |
| Ollama（自托管） | LLM + Embedding |
| vLLM / LM Studio / LocalAI（自托管） | LLM + Embedding |

## 支持的 TTS 与 ASR 服务

| 服务 | 类型 |
|---|---|
| OpenAI 兼容 `/audio/speech` | 语音合成 |
| Edge TTS（免费） | 语音合成 |
| 本地 HTTP TTS 桥接（`POST /tts`） | 语音合成 |
| 浏览器 `speechSynthesis` | 语音合成（客户端） |
| OpenAI Whisper 兼容 `/audio/transcriptions` | 语音识别 |
| 本地 HTTP ASR 桥接（`POST /asr`） | 语音识别 |
| 浏览器 `SpeechRecognition` | 语音识别（客户端） |

> 本地 HTTP 桥接可以把 CosyVoice、GPT-SoVITS、FishSpeech、FunASR、SenseVoice、whisper.cpp 或 sherpa-onnx 包在一个很小的服务后面，无需改动核心代码。

## 架构一览

```text
┌────────────── 管理后台 ──────────────┐        ┌───────────── 浏览器 SDK ─────────────┐
│ 智能体 · 知识库 · 形象                │        │ 麦克风 → ASR → 智能体 → TTS → 播放   │
│ LLM / TTS / ASR 供应商 · 嵌入 Key     │        │ WebGL2 抠像 + idle/talking 视频      │
└───────────────────┬───────────────────┘        └───────────────────┬───────────────────┘
                    │ REST + WebSocket                                  │
                    └──────────────── Fastify 服务 ────────────────────┘
                          SQLite · 加密密钥 · 供应商代理
```

完整请求流程、会话协议与渲染管线见 [docs/architecture.md](./docs/architecture.md)。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VOCTICA_MASTER_KEY` | 开发默认值 | **务必设置。** 用于加密供应商凭据；变更后已存凭据失效。 |
| `VOCTICA_ADMIN_USERNAME` / `VOCTICA_ADMIN_PASSWORD` | `admin` / `admin12345` | 首次启动创建的管理员（仅当用户表为空时）。 |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | 服务监听地址。 |
| `VOCTICA_DATA_DIR` / `VOCTICA_DB_PATH` | `./data` / `./data/voctica.sqlite` | 媒体、SDK 文件与 SQLite 位置。 |
| `VOCTICA_ALLOW_PRIVATE_PROVIDERS` | `true` | 允许供应商地址指向内网（Ollama/vLLM/本地 TTS）。云元数据地址始终禁止。 |
| `VOCTICA_PUBLIC_URL` | 空 | 生成嵌入代码时使用的站点地址。 |
| `LOG_LEVEL` | `info` | pino 日志级别。 |

## 已知限制（v0.1）

- PDF 解析依赖 `pdftotext`（poppler）或降级方案；DOCX 需要 `unzip`。复杂文档建议转成 Markdown。
- ASR 为逐句批式（录音 → 上传 → 转写）；流式中间结果将在 v0.2 提供。
- 向量检索是对 SQLite 中 JSON 向量做余弦相似度——几千分块没问题；`sqlite-vec` / pgvector 已列入计划。
- 完整测试基于 Chromium 系浏览器。Firefox 使用云端 ASR/TTS 可用；Safari 的 AudioWorklet 与 WebGL2 需手工验证。
- 单一管理员角色，暂无审计日志。

## 安全说明

- 供应商 API Key 使用 AES-256-GCM（`VOCTICA_MASTER_KEY`）加密存储，接口只返回掩码（`****abcd`）。
- 浏览器永远拿不到供应商凭据；所有模型与语音调用由服务端代理。
- 智能体嵌入 Key 以哈希存储，可限制来源域名、可限流、可随时删除。
- 上传有大小限制、MIME 嗅探，媒体按 UUID 命名存放；`/media/` 不提供目录列表。
- 生产环境请启用 HTTPS；`NODE_ENV=production` 时会话 Cookie 带 `Secure`。
- 详细威胁模型见 [SECURITY.md](./SECURITY.md)。

## API 速览

管理接口（会话 Cookie）：`/api/auth/login`、`/api/llm-providers`、`/api/voice-providers`、`/api/knowledge-bases`、`/api/avatars`、`/api/agents`（另有 `/:id/publish`、`/:id/keys`、`/:id/test-chat`）。

运行时接口（智能体 Key）：`POST /api/v1/session` → `{ sessionId, wsPath, agent }`，随后连接该路径的 WebSocket；JSON 控制帧（`state`、`asr.final`、`llm.delta`、`tts.end`、`llm.done`、`error`）加二进制 TTS 音频帧。SDK 发送 `text`、`audio.start` / 二进制音频 / `audio.end`，以及 `interrupt`。

## ❤️ 贡献

欢迎 Issue 和 Pull Request！最直接的帮助是端到端试一遍，告诉我们语音链路、抠像或后台流程哪里有问题。

### 适合起步的贡献

- **新的供应商适配器** —— 在 `packages/core/src/providers/` 新增文件，并在 `packages/shared` 的预设列表中注册。
- **示例绿幕素材** —— 为 `examples/` 提供简短、许可清晰的片段。
- **文档** —— 形象拍摄技巧、浏览器排障、部署方案。
- **Bug 报告** —— 浏览器/系统、点了什么、期望是什么、控制台输出。

### 开发环境

```bash
pnpm install
pnpm --filter @voctica/shared build && pnpm --filter @voctica/core build
pnpm --filter @voctica/sdk build && pnpm --filter @voctica/web build && pnpm --filter @voctica/server build
pnpm test
```

- 一个 PR 只做一件事；逻辑变更请补测试。
- 不要提交真实的 API Key 或私人录像。
- 媒体/素材贡献必须附带许可与人物的知情同意。

## 🌍 社区

- GitHub Issues：Bug 报告、功能请求、问题。
- GitHub Discussions：晒出你的数字人，分享形象拍摄经验。
- 安全：请通过私有安全公告（Repository → Security）报告，不要公开 Issue。

## ❤️ 特别感谢

感谢每一位试用、提 Issue、录制演示素材和提交 PR 的人——每一份反馈都让数字人循环更顺畅一点。

<br>

## ⭐ Star 历史

> [!TIP]
> 如果这个项目对你有用，或你好奇它接下来会走向哪里，请给它一个 Star。这是维护这个开源项目的动力 <3

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=tinyxinxin/voctica&type=Date)](https://star-history.com/#tinyxinxin/voctica&Date)

</div>

<div align="center">

_不需要 GPU，不需要 Python，只要两段视频和一行脚本。_

</div>
