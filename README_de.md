<p align="center">
  <img src="./docs/public/images/banner.svg" alt="Digital Human Studio – selbst gehostete Digital-Human-Plattform" width="900">
</p>

<p align="center">
  <a href="#schnellstart"><strong>Schnellstart</strong></a>
  &nbsp; · &nbsp;
  <a href="#hauptfunktionen"><strong>Funktionen</strong></a>
  &nbsp; · &nbsp;
  <a href="#agent-in-5-minuten-konfigurieren"><strong>Dokumentation</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/architecture.md"><strong>Architektur</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/providers.md"><strong>Provider</strong></a>
</p>

<p align="center">
  <a href="https://github.com/tinyxinxin/digital-human-studio/releases/latest"><img src="https://img.shields.io/github/v/release/tinyxinxin/digital-human-studio?color=38bdf8" alt="Release"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-22+-blue.svg" alt="Node"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5+-3178c6.svg" alt="TypeScript"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-green.svg" alt="License"></a>
  <a href="./SECURITY.md"><img src="https://img.shields.io/badge/security-policy-blue.svg" alt="Security"></a>
</p>

---

<p align="center">Die quelloffene, selbst gehostete Plattform für digitale Menschen. Lade zwei Green-Screen-Videos einer Person hoch, verbinde beliebige LLM-, TTS- und ASR-Provider und binde mit einem einzigen Script-Tag einen sprechenden Avatar auf jeder Webseite ein.</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README_zh-CN.md">简体中文</a> ·
  <a href="./README_ja.md">日本語</a> ·
  <a href="./README_de.md">Deutsch</a> ·
  <a href="./README_fr.md">Français</a>
</p>

<p align="center">
  <img src="./docs/public/images/dashboard.png" alt="Digital Human Studio Admin-Konsole — Agent-Konfiguration">
</p>

## Hauptfunktionen

1. 💯 **Kostenlos & Open Source.** Apache-2.0, selbst gehostet, keine Telemetrie.
2. 🛡️ **Eigene Daten.** SQLite + lokale Dateien; API-Schlüssel der Provider werden verschlüsselt gespeichert; der Browser sieht nie Provider-Zugangsdaten.
3. 🎬 **Avatar aus zwei Clips.** Ein `idle`-Loop und ein `talking`-Loop – gleiche Auflösung, grüner oder blauer Hintergrund – mit Echtzeit-WebGL2-Chromakey und unsichtbarem Crossfade, wenn TTS startet und endet.
4. 🧠 **Beliebiges LLM.** OpenAI, DeepSeek, DashScope (Qwen), Moonshot, Zhipu, SiliconFlow, Volcengine Ark, OpenRouter, Ollama, vLLM, LM Studio – alles, was OpenAI-kompatibel ist.
5. 🗣️ **Beliebige Stimme.** TTS: OpenAI-kompatibel, Edge TTS (kostenlos), lokales HTTP, Browser-`speechSynthesis`. ASR: OpenAI-Whisper-kompatibel, lokales HTTP, Browser-`SpeechRecognition`.
6. 📚 **Wissensbasis mit Quellenangaben.** PDF / DOCX / Markdown / TXT / HTML hochladen, automatisch chunken und einbetten, Suche testen, Quellen in Antworten nennen.
7. 🧩 **Agenten ohne Workflow-Editor.** Modell, Prompt, Wissensbasen, Avatar und Stimme konfigurieren, veröffentlichen und den Embed-Snippet kopieren.
8. 🌐 **Ein-Zeilen-Einbindung.** `<script src=".../sdk/dhs.iife.js">` auf jeder Seite oder die eigenständige Seite `/embed/<agentKey>`.
9. 🐳 **Docker-fertig.** `docker compose up` und läuft; kein GPU, kein Python, keine Modellgewichte.

## Schnellstart

### Docker-Deployment (empfohlen)

macOS / Linux / Windows (Docker Desktop):

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
cp .env.example .env       # DHS_MASTER_KEY setzen und Admin-Passwort ändern
docker compose up -d --build
# http://localhost:3000 öffnen (Login mit DHS_ADMIN_USERNAME / DHS_ADMIN_PASSWORD)
```

> Für Mikrofonzugriff auf jedem Nicht-localhost-Host ist HTTPS erforderlich. In Produktion einen Reverse-Proxy (Caddy, Nginx) davorsetzen.

### Aus dem Quellcode starten

Voraussetzungen: Node.js >= 22, pnpm >= 10, `ffmpeg` und `ffprobe` im PATH.

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm --filter @dhs/server start
```

Entwicklung: `pnpm --filter @dhs/server dev` (Port 3000) und `pnpm --filter @dhs/web dev` (Port 5173, proxyt `/api`).

## Agent in 5 Minuten konfigurieren

1. **Modelle** → LLM-Provider hinzufügen (Preset wählen oder Base-URL eintragen); optional einen Embedding-Provider für RAG. *Verbindung testen*.
2. **Stimme** → TTS-Provider (Edge TTS ist kostenlos) und ASR-Provider (z. B. Whisper-kompatibel) hinzufügen.
3. **Avatare** → Avatar anlegen, `idle.mp4` und `talking.mp4` hochladen – **gleiche Breite × Höhe**, grüner oder blauer Hintergrund – optional ein Cover.
4. **Wissensbasen** → Basis anlegen, Embedding-Provider/-Modell wählen, Dokumente hochladen, Testsuche auf der Seite „Abruf testen“.
5. **Agenten** → Agent anlegen, LLM, Modell, System-Prompt, verknüpfte Wissensbasen, Avatar, TTS/ASR und Begrüßung wählen; speichern, veröffentlichen, Embed-Key erzeugen.

### Einbetten

```html
<script src="https://your-host/sdk/dhs.iife.js"></script>
<script>
  const dh = new DigitalHuman.DigitalHuman({ agentKey: "dhs_...", baseUrl: "https://your-host" });
  dh.start();
</script>
```

Oder die eigenständige Seite öffnen: `https://your-host/embed/<agentKey>`.

### Avatar-Video-Leitfaden (wichtig)

- **Zwei Clips, gleiche Auflösung**: `idle` (Loop, ruhige Pose) und `talking` (Loop, sprechende Pose). Uploads mit anderer Breite/Höhe als der andere Clip werden abgelehnt.
- **Grüner oder blauer Hintergrund hinter der Person**, gleichmäßig beleuchtet, keine Schatten auf dem Hintergrund; keine grüne Kleidung. Standard-Keyfarbe `#00B140` (grün); blau `#0047BB` geht auch.
- Beide Clips an **derselben Stativ-/Kameraposition** aufnehmen; gleiche erste Frames, damit der Crossfade unsichtbar ist.
- Empfehlung: 1080×1920 (9:16) oder 1080×1080, 25–30 fps, H.264 MP4, je 10–30 s, unter 100 MB.
- Threshold / Feather / Despill sind pro Avatar im Admin anpassbar.

## Unterstützte LLM- & Embedding-Dienste

| Dienst | Typ |
|---|---|
| OpenAI und kompatible Endpoints | LLM + Embedding |
| DeepSeek | LLM |
| Alibaba Cloud DashScope (Qwen) | LLM + Embedding |
| Moonshot / Kimi | LLM |
| Zhipu GLM | LLM |
| SiliconFlow | LLM + Embedding |
| Volcengine Ark | LLM |
| OpenRouter | LLM |
| Ollama (selbst gehostet) | LLM + Embedding |
| vLLM / LM Studio / LocalAI (selbst gehostet) | LLM + Embedding |

## Unterstützte TTS- & ASR-Dienste

| Dienst | Typ |
|---|---|
| OpenAI-kompatibel `/audio/speech` | Text-to-Speech |
| Edge TTS (kostenlos) | Text-to-Speech |
| Lokaler HTTP-TTS-Bridge (`POST /tts`) | Text-to-Speech |
| Browser `speechSynthesis` | Text-to-Speech (Client) |
| OpenAI-Whisper-kompatibel `/audio/transcriptions` | Speech-to-Text |
| Lokaler HTTP-ASR-Bridge (`POST /asr`) | Speech-to-Text |
| Browser `SpeechRecognition` | Speech-to-Text (Client) |

## Architektur auf einen Blick

```text
┌────────────── Admin-Konsole ──────────────┐        ┌───────────── Browser-SDK ─────────────┐
│ Agenten · Wissensbasen · Avatare          │        │ Mikrofon → ASR → Agent → TTS → Lautsprecher │
│ LLM / TTS / ASR-Provider · Embed-Keys    │        │ WebGL2-Chromakey + idle/talking-Video │
└───────────────────┬──────────────────────┘        └───────────────────┬──────────────────────┘
                    │ REST + WebSocket                                  │
                    └──────────────── Fastify-Server ───────────────────┘
                          SQLite · verschlüsselte Secrets · Provider-Proxy
```

Details zu Ablauf, Session-Protokoll und Rendering in [docs/architecture.md](./docs/architecture.md).

## Umgebungsvariablen

| Variable | Standard | Beschreibung |
|---|---|---|
| `DHS_MASTER_KEY` | Dev-Wert | **Setzen.** Verschlüsselt Provider-Zugangsdaten; ändern macht gespeicherte Zugangsdaten ungültig. |
| `DHS_ADMIN_USERNAME` / `DHS_ADMIN_PASSWORD` | `admin` / `admin12345` | Bootstrap-Admin, wird nur bei leerer Benutzertabelle angelegt. |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Listen-Adresse des Servers. |
| `DHS_DATA_DIR` / `DHS_DB_PATH` | `./data` / `./data/dhs.sqlite` | Ort für Medien, SDK und SQLite. |
| `DHS_ALLOW_PRIVATE_PROVIDERS` | `true` | Provider-URLs im privaten Netz erlauben (Ollama/vLLM/lokales TTS). Cloud-Metadaten-Hosts sind immer gesperrt. |
| `DHS_PUBLIC_URL` | leer | Basis-URL für generierte Embed-Snippets. |
| `LOG_LEVEL` | `info` | pino-Loglevel. |

## Bekannte Einschränkungen (v0.1)

- PDF-Extraktion nutzt `pdftotext` (poppler) oder einen kleinen Fallback; DOCX braucht `unzip`. Komplexe Dokumente lieber als Markdown hochladen.
- ASR ist Batch pro Äußerung (aufnehmen → hochladen → transkribieren); Streaming-Teilergebnisse kommen in v0.2.
- Vektorsuche ist Kosinus über JSON-Embeddings in SQLite – gut für Tausende Chunks; `sqlite-vec`/pgvector geplant.
- Voll getestet auf Chromium-Browsern. Firefox funktioniert mit Cloud-ASR/TTS; Safari braucht manuelle Prüfung für AudioWorklet und WebGL2.
- Eine Admin-Rolle, noch kein Audit-Log.

## Sicherheit

- Provider-API-Keys werden mit AES-256-GCM (`DHS_MASTER_KEY`) verschlüsselt und nur maskiert (`****abcd`) zurückgegeben.
- Der Browser erhält niemals Provider-Zugangsdaten; alle Modell- und Sprachaufrufe laufen über den Server.
- Agent-Embed-Keys werden gehasht gespeichert, können auf Origins beschränkt, rate-limitiert und jederzeit gelöscht werden.
- Uploads sind größenbeschränkt, MIME-geprüft und unter UUID-Namen gespeichert; `/media/` listet keine Verzeichnisse.
- In Produktion HTTPS aktivieren; mit `NODE_ENV=production` erhalten Cookies `Secure`.
- Bedrohungsmodell in [SECURITY.md](./SECURITY.md).

## ❤️ Mitwirken

Issues und Pull Requests sind willkommen! Am meisten hilft es, wenn du es einmal Ende-zu-Ende ausprobierst und berichtest, wo Sprachschleife, Chromakey oder Admin-Flow haken.

### Gute erste Beiträge

- **Neue Provider-Adapter** – Datei unter `packages/core/src/providers/` anlegen und in den Presets in `packages/shared` registrieren.
- **Demo-Green-Screen-Material** – kurze, frei lizenzierte Clips für `examples/`.
- **Doku** – Aufnahme-Tipps, Browser-Fehlerbehebung, Deployment-Rezepte.
- **Bug-Reports** – Browser/OS, Klickweg, Erwartung, Konsolenausgabe.

### Entwicklungsumgebung

```bash
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm test
```

## ❤️ Besonderer Dank

Danke an alle, die testen, Issues öffnen, Demo-Clips aufnehmen und PRs schicken.

<br>

## ⭐ Star History

> [!TIP]
> Wenn dir das Projekt hilft oder du neugierig bist, wohin es geht, gib ihm gerne einen Star. Er ist die treibende Kraft hinter diesem Open-Source-Projekt <3

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=tinyxinxin/digital-human-studio&type=Date)](https://star-history.com/#tinyxinxin/digital-human-studio&Date)

</div>

<div align="center">

_Kein GPU, kein Python. Nur zwei Clips und ein Script-Tag._

</div>
