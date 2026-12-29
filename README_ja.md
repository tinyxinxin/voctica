<p align="center">
  <img src="./docs/public/images/banner.svg" alt="Digital Human Studio – セルフホスト型デジタルヒューマンプラットフォーム" width="900">
</p>

<p align="center">
  <a href="#クイックスタート"><strong>クイックスタート</strong></a>
  &nbsp; · &nbsp;
  <a href="#主な機能"><strong>機能</strong></a>
  &nbsp; · &nbsp;
  <a href="#5-分でエージェントを設定"><strong>ドキュメント</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/architecture.md"><strong>アーキテクチャ</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/providers.md"><strong>プロバイダー</strong></a>
</p>

<p align="center">
  <a href="https://github.com/tinyxinxin/digital-human-studio/releases/latest"><img src="https://img.shields.io/github/v/release/tinyxinxin/digital-human-studio?color=38bdf8" alt="Release"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-22+-blue.svg" alt="Node"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5+-3178c6.svg" alt="TypeScript"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-green.svg" alt="License"></a>
  <a href="./SECURITY.md"><img src="https://img.shields.io/badge/security-policy-blue.svg" alt="Security"></a>
</p>

---

<p align="center">オープンソースでセルフホスト可能なデジタルヒューマンプラットフォーム。同じ人物のグリーンバック動画 2 本をアップロードし、任意の LLM・TTS・ASR を接続すれば、1 行のスクリプトで話すアバターをどこにでも埋め込めます。</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README_zh-CN.md">简体中文</a> ·
  <a href="./README_ja.md">日本語</a> ·
  <a href="./README_de.md">Deutsch</a> ·
  <a href="./README_fr.md">Français</a>
</p>

<p align="center">
  <img src="./docs/public/images/dashboard.png" alt="Digital Human Studio 管理画面 — エージェント設定">
</p>

## 主な機能

1. 💯 **無料・オープンソース。** Apache-2.0、セルフホスト、テレメトリーなし。
2. 🛡️ **データは自分の手元に。** SQLite + ローカルファイル。プロバイダーの API キーは暗号化して保存。ブラウザーにプロバイダーの認証情報は渡りません。
3. 🎬 **2 本の動画で駆動するアバター。** `idle`（静止）と `talking`（発話）の 2 本——同解像度・グリーン/ブルーバック——を WebGL2 でリアルタイムにクロマキーし、TTS の再生開始・終了に合わせてクロスフェードで切り替えます。
4. 🧠 **任意の LLM。** OpenAI、DeepSeek、DashScope（Qwen）、Moonshot、Zhipu、SiliconFlow、Volcengine Ark、OpenRouter、Ollama、vLLM、LM Studio——OpenAI 互換のエンドポイントなら何でも。
5. 🗣️ **任意の音声。** TTS: OpenAI 互換、Edge TTS（無料）、ローカル HTTP、ブラウザー `speechSynthesis`。ASR: OpenAI Whisper 互換、ローカル HTTP、ブラウザー `SpeechRecognition`。
6. 📚 **引用付きナレッジベース。** PDF / DOCX / Markdown / TXT / HTML をアップロードし、自動でチャンク化・埋め込み。検索テストと回答への出典表示。
7. 🧩 **ワークフローエディター不要のエージェント。** モデル・プロンプト・ナレッジベース・アバター・音声を設定して公開し、埋め込みスニペットをコピーするだけ。
8. 🌐 **1 行で埋め込み。** どのページにも `<script src=".../sdk/dhs.iife.js">`、または単体ページ `/embed/<agentKey>`。
9. 🐳 **Docker 対応。** `docker compose up` で起動。GPU も Python もモデル重みも不要。

## クイックスタート

### Docker デプロイ（推奨）

macOS / Linux / Windows（Docker Desktop）：

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
cp .env.example .env       # DHS_MASTER_KEY を設定し、管理者パスワードを変更
docker compose up -d --build
# http://localhost:3000 を開く（DHS_ADMIN_USERNAME / DHS_ADMIN_PASSWORD でログイン）
```

> localhost 以外ではマイクアクセスに HTTPS が必要です。本番環境では前面にリバースプロキシ（Caddy、Nginx）を置いてください。

### ソースから実行

必要環境：Node.js >= 22、pnpm >= 10、`ffmpeg` と `ffprobe` が PATH にあること。

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm --filter @dhs/server start
```

開発：`pnpm --filter @dhs/server dev`（ポート 3000）と `pnpm --filter @dhs/web dev`（ポート 5173、`/api` をプロキシ）。

## 5 分でエージェントを設定

1. **モデル** → LLM プロバイダーを追加（プリセットを選ぶか Base URL を入力）。RAG を使うなら Embedding プロバイダーも追加。「接続テスト」を押す。
2. **音声** → TTS（まずは無料の Edge TTS）と ASR（Whisper 互換など）を追加。
3. **アバター** → アバターを作成し、`idle.mp4` と `talking.mp4` をアップロード——**幅と高さが完全一致**、グリーンまたはブルーバック——必要ならカバー画像も。
4. **ナレッジベース** → 作成して Embedding プロバイダー/モデルを選び、ドキュメントをアップロードし、検索テストでクエリを試す。
5. **エージェント** → 作成して LLM・モデル・System Prompt・ナレッジベース・アバター・TTS/ASR・挨拶を設定。保存して公開し、埋め込みキーを生成。

### 埋め込み

```html
<script src="https://your-host/sdk/dhs.iife.js"></script>
<script>
  const dh = new DigitalHuman.DigitalHuman({ agentKey: "dhs_...", baseUrl: "https://your-host" });
  dh.start();
</script>
```

単体ページ：`https://your-host/embed/<agentKey>`。

### アバター動画のガイド（重要）

- **2 本のクリップ、同解像度**：`idle`（ループ・静かな姿勢）と `talking`（ループ・発話姿勢）。幅/高さが他方と異なるアップロードは拒否されます。
- **人物の背後はグリーンまたはブルースクリーン**、均一な照明、背景に影を落とさない。緑の服は避ける。既定のキーカラーは `#00B140`（緑）、青の `#0047BB` も可。
- 2 本とも**同じ三脚・カメラ位置**で撮影し、最初のフレームを合わせるとクロスフェードが目立ちません。
- 推奨：1080×1920（9:16）または 1080×1080、25–30 fps、H.264 MP4、各 10–30 秒、100 MB 以下。
- しきい値・フェザー・デスピルはアバターごとに管理画面で調整可能。

## 対応 LLM・Embedding サービス

| サービス | 種類 |
|---|---|
| OpenAI および互換エンドポイント | LLM + Embedding |
| DeepSeek | LLM |
| Alibaba Cloud DashScope（Qwen） | LLM + Embedding |
| Moonshot / Kimi | LLM |
| Zhipu GLM | LLM |
| SiliconFlow | LLM + Embedding |
| Volcengine Ark | LLM |
| OpenRouter | LLM |
| Ollama（セルフホスト） | LLM + Embedding |
| vLLM / LM Studio / LocalAI（セルフホスト） | LLM + Embedding |

## 対応 TTS・ASR サービス

| サービス | 種類 |
|---|---|
| OpenAI 互換 `/audio/speech` | 音声合成 |
| Edge TTS（無料） | 音声合成 |
| ローカル HTTP TTS ブリッジ（`POST /tts`） | 音声合成 |
| ブラウザー `speechSynthesis` | 音声合成（クライアント） |
| OpenAI Whisper 互換 `/audio/transcriptions` | 音声認識 |
| ローカル HTTP ASR ブリッジ（`POST /asr`） | 音声認識 |
| ブラウザー `SpeechRecognition` | 音声認識（クライアント） |

## アーキテクチャ概要

```text
┌────────────── 管理画面 ──────────────┐        ┌───────────── ブラウザー SDK ─────────────┐
│ エージェント · ナレッジベース · アバター │        │ マイク → ASR → エージェント → TTS → 再生 │
│ LLM / TTS / ASR プロバイダー · キー      │        │ WebGL2 クロマキー + idle/talking 動画  │
└───────────────────┬──────────────────┘        └───────────────────┬──────────────────────┘
                    │ REST + WebSocket                                  │
                    └──────────────── Fastify サーバー ─────────────────┘
                          SQLite · 暗号化シークレット · プロバイダープロキシ
```

詳細は [docs/architecture.md](./docs/architecture.md) を参照。

## 環境変数

| 変数 | 既定値 | 説明 |
|---|---|---|
| `DHS_MASTER_KEY` | 開発用既定値 | **必ず設定。** プロバイダー認証情報を暗号化します。変更すると保存済み認証情報は無効になります。 |
| `DHS_ADMIN_USERNAME` / `DHS_ADMIN_PASSWORD` | `admin` / `admin12345` | 初回起動時の管理者（ユーザーテーブルが空のときのみ作成）。 |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | サーバーのリッスンアドレス。 |
| `DHS_DATA_DIR` / `DHS_DB_PATH` | `./data` / `./data/dhs.sqlite` | メディア、SDK、SQLite の場所。 |
| `DHS_ALLOW_PRIVATE_PROVIDERS` | `true` | プライベートネットワークのプロバイダー URL を許可（Ollama/vLLM/ローカル TTS 用）。クラウドメタデータのホストは常に拒否。 |
| `DHS_PUBLIC_URL` | 空 | 埋め込みスニペット生成に使う公開 URL。 |
| `LOG_LEVEL` | `info` | pino のログレベル。 |

## 既知の制限（v0.1）

- PDF 抽出は `pdftotext`（poppler）または小さなフォールバックに依存。DOCX は `unzip` が必要。複雑な文書は Markdown に変換してください。
- ASR は発話ごとのバッチ（録音 → アップロード → 文字起こし）。ストリーミングの途中結果は v0.2 で。
- ベクトル検索は SQLite の JSON 埋め込みに対するコサイン類似度——数千チャンクなら十分。`sqlite-vec` / pgvector は計画中。
- Chromium 系ブラウザーで完全にテスト済み。Firefox はクラウド ASR/TTS で動作。Safari は AudioWorklet と WebGL2 を手動確認してください。
- 管理者ロールは 1 種類のみで、監査ログはまだありません。

## セキュリティ

- プロバイダーの API キーは AES-256-GCM（`DHS_MASTER_KEY`）で暗号化し、API はマスク値（`****abcd`）のみ返します。
- ブラウザーはプロバイダーの認証情報を受け取りません。すべてのモデル・音声呼び出しはサーバー経由です。
- エージェントの埋め込みキーはハッシュ保存され、オリジン制限・レート制限・削除が可能です。
- アップロードはサイズ制限・MIME 検査・UUID 名で保存。`/media/` にディレクトリリスティングはありません。
- 本番では HTTPS を有効に。`NODE_ENV=production` で Cookie に `Secure` が付きます。
- 脅威モデルは [SECURITY.md](./SECURITY.md)。

## ❤️ コントリビュート

Issue と Pull Request を歓迎します。一番の助けは、エンドツーエンドで試して音声ループ・クロマキー・管理画面のどこが壊れたかを教えていただくことです。

### はじめの一歩

- **プロバイダーアダプターの追加** —— `packages/core/src/providers/` にファイルを追加し、`packages/shared` のプリセットに登録。
- **デモ用グリーンバック素材** —— `examples/` 用の短くライセンスの明確なクリップ。
- **ドキュメント** —— 撮影のコツ、ブラウザーのトラブルシューティング、デプロイ事例。
- **バグ報告** —— ブラウザー/OS、操作内容、期待値、コンソール出力。

### 開発環境

```bash
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm test
```

## ❤️ 特別な感谢

試してくれた人、Issue を上げてくれた人、デモ素材を撮ってくれた人、PR をくれた人に感謝します。

<br>

## ⭐ Star History

> [!TIP]
> このプロジェクトが役に立った、または今後が気になるという方は、Star を付けてください。オープンソースを維持する力になります <3

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=tinyxinxin/digital-human-studio&type=Date)](https://star-history.com/#tinyxinxin/digital-human-studio&Date)

</div>

<div align="center">

_GPU も Python もいらない。2 本の動画と 1 行のタグだけで。_

</div>
