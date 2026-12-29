<p align="center">
  <img src="./docs/public/images/banner.svg" alt="Digital Human Studio – plateforme d'humains numériques auto-hébergée" width="900">
</p>

<p align="center">
  <a href="#démarrage-rapide"><strong>Démarrage rapide</strong></a>
  &nbsp; · &nbsp;
  <a href="#fonctionnalités-clés"><strong>Fonctionnalités</strong></a>
  &nbsp; · &nbsp;
  <a href="#configurer-un-agent-en-5-minutes"><strong>Documentation</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/architecture.md"><strong>Architecture</strong></a>
  &nbsp; · &nbsp;
  <a href="./docs/providers.md"><strong>Fournisseurs</strong></a>
</p>

<p align="center">
  <a href="https://github.com/tinyxinxin/digital-human-studio/releases/latest"><img src="https://img.shields.io/github/v/release/tinyxinxin/digital-human-studio?color=38bdf8" alt="Release"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-22+-blue.svg" alt="Node"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5+-3178c6.svg" alt="TypeScript"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-green.svg" alt="License"></a>
  <a href="./SECURITY.md"><img src="https://img.shields.io/badge/security-policy-blue.svg" alt="Security"></a>
</p>

---

<p align="center">La plateforme open source et auto-hébergée pour créer des humains numériques. Téléversez deux vidéos fond vert d'une même personne, connectez n'importe quel fournisseur LLM, TTS et ASR, et intégrez un avatar parlant sur n'importe quelle page avec une seule balise script.</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README_zh-CN.md">简体中文</a> ·
  <a href="./README_ja.md">日本語</a> ·
  <a href="./README_de.md">Deutsch</a> ·
  <a href="./README_fr.md">Français</a>
</p>

<p align="center">
  <img src="./docs/public/images/dashboard.png" alt="Console d'administration Digital Human Studio — configuration d'un agent">
</p>

## Fonctionnalités clés

1. 💯 **Gratuit et open source.** Apache-2.0, auto-hébergé, sans télémétrie.
2. 🛡️ **Vos données restent chez vous.** SQLite + fichiers locaux ; les clés API des fournisseurs sont chiffrées au repos ; le navigateur ne voit jamais les identifiants des fournisseurs.
3. 🎬 **Avatar piloté par deux clips.** Un `idle` (statique) et un `talking` (parole) — même résolution, fond vert ou bleu — avec incrustation chroma WebGL2 en temps réel et fondu enchaîné invisible quand la synthèse vocale démarre ou s'arrête.
4. 🧠 **N'importe quel LLM.** OpenAI, DeepSeek, DashScope (Qwen), Moonshot, Zhipu, SiliconFlow, Volcengine Ark, OpenRouter, Ollama, vLLM, LM Studio — tout ce qui est compatible OpenAI.
5. 🗣️ **N'importe quelle voix.** TTS : compatible OpenAI, Edge TTS (gratuit), HTTP local, `speechSynthesis` du navigateur. ASR : compatible OpenAI Whisper, HTTP local, `SpeechRecognition` du navigateur.
6. 📚 **Base de connaissances avec citations.** Téléversez PDF / DOCX / Markdown / TXT / HTML, découpage et vecteurs automatiques, test de recherche, sources citées dans les réponses.
7. 🧩 **Des agents sans éditeur de workflow.** Configurez modèle, prompt, bases de connaissances, avatar et voix ; publiez et copiez le code d'intégration.
8. 🌐 **Intégration en une ligne.** `<script src=".../sdk/dhs.iife.js">` sur n'importe quelle page, ou la page autonome `/embed/<agentKey>`.
9. 🐳 **Prêt pour Docker.** `docker compose up` et c'est parti ; pas de GPU, pas de Python, pas de poids de modèle.

## Démarrage rapide

### Déploiement Docker (recommandé)

macOS / Linux / Windows (Docker Desktop) :

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
cp .env.example .env       # définir DHS_MASTER_KEY et changer le mot de passe admin
docker compose up -d --build
# ouvrir http://localhost:3000 (connexion avec DHS_ADMIN_USERNAME / DHS_ADMIN_PASSWORD)
```

> HTTPS est requis pour l'accès au micro sur tout hôte autre que localhost. En production, placez un reverse proxy (Caddy, Nginx) devant.

### Lancer depuis les sources

Prérequis : Node.js >= 22, pnpm >= 10, `ffmpeg` et `ffprobe` dans le PATH.

```bash
git clone https://github.com/tinyxinxin/digital-human-studio.git
cd digital-human-studio
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm --filter @dhs/server start
```

Développement : `pnpm --filter @dhs/server dev` (port 3000) et `pnpm --filter @dhs/web dev` (port 5173, proxy `/api`).

## Configurer un agent en 5 minutes

1. **Modèles** → ajoutez un fournisseur LLM (preset ou URL de base) ; ajoutez éventuellement un fournisseur d'embeddings pour le RAG. *Tester la connexion*.
2. **Voix** → ajoutez un fournisseur TTS (Edge TTS est gratuit) et un fournisseur ASR (par ex. compatible Whisper).
3. **Avatars** → créez un avatar, téléversez `idle.mp4` et `talking.mp4` — **même largeur × hauteur**, fond vert ou bleu — et éventuellement une couverture.
4. **Bases de connaissances** → créez une base, choisissez le fournisseur/modèle d'embeddings, téléversez des documents, testez une requête sur la page de test.
5. **Agents** → créez un agent, choisissez LLM, modèle, prompt système, bases liées, avatar, TTS/ASR et message d'accueil ; enregistrez, publiez, générez une clé d'intégration.

### Intégrer

```html
<script src="https://your-host/sdk/dhs.iife.js"></script>
<script>
  const dh = new DigitalHuman.DigitalHuman({ agentKey: "dhs_...", baseUrl: "https://your-host" });
  dh.start();
</script>
```

Ou ouvrez la page autonome : `https://your-host/embed/<agentKey>`.

### Guide des vidéos d'avatar (important)

- **Deux clips, même résolution** : `idle` (boucle, pose calme) et `talking` (boucle, en train de parler). Les téléversements dont la largeur/hauteur diffère de l'autre clip sont refusés.
- **Fond vert ou bleu derrière la personne**, éclairage homogène, pas d'ombre sur le fond ; évitez les vêtements verts. Couleur de key par défaut `#00B140` (vert) ; le bleu `#0047BB` convient aussi.
- Filmez les deux clips sur **le même trépied / la même position de caméra** ; les premières images doivent correspondre pour un fondu invisible.
- Recommandé : 1080×1920 (9:16) ou 1080×1080, 25–30 i/s, H.264 MP4, 10–30 s chacun, moins de 100 Mo.
- Seuil / feather / despill sont réglables par avatar dans l'admin.

## Services LLM et Embeddings pris en charge

| Service | Type |
|---|---|
| OpenAI et points de terminaison compatibles | LLM + Embedding |
| DeepSeek | LLM |
| Alibaba Cloud DashScope (Qwen) | LLM + Embedding |
| Moonshot / Kimi | LLM |
| Zhipu GLM | LLM |
| SiliconFlow | LLM + Embedding |
| Volcengine Ark | LLM |
| OpenRouter | LLM |
| Ollama (auto-hébergé) | LLM + Embedding |
| vLLM / LM Studio / LocalAI (auto-hébergé) | LLM + Embedding |

## Services TTS et ASR pris en charge

| Service | Type |
|---|---|
| `/audio/speech` compatible OpenAI | Synthèse vocale |
| Edge TTS (gratuit) | Synthèse vocale |
| Pont HTTP TTS local (`POST /tts`) | Synthèse vocale |
| `speechSynthesis` du navigateur | Synthèse vocale (client) |
| `/audio/transcriptions` compatible OpenAI Whisper | Reconnaissance vocale |
| Pont HTTP ASR local (`POST /asr`) | Reconnaissance vocale |
| `SpeechRecognition` du navigateur | Reconnaissance vocale (client) |

## Aperçu de l'architecture

```text
┌────────────── Console d'administration ──────────────┐   ┌───────────── SDK navigateur ─────────────┐
│ agents · bases de connaissances · avatars            │   │ micro → ASR → agent → TTS → haut-parleur │
│ fournisseurs LLM / TTS / ASR · clés d'intégration   │   │ chroma WebGL2 + vidéos idle/talking      │
└───────────────────┬──────────────────────────────────┘   └───────────────────┬───────────────────────┘
                    │ REST + WebSocket                                       │
                    └──────────────── Serveur Fastify ───────────────────────┘
                          SQLite · secrets chiffrés · proxy fournisseurs
```

Voir [docs/architecture.md](./docs/architecture.md) pour le flux complet, le protocole de session et le rendu.

## Variables d'environnement

| Variable | Défaut | Description |
|---|---|---|
| `DHS_MASTER_KEY` | valeur de dev | **À définir.** Chiffre les identifiants des fournisseurs ; la changer les invalide. |
| `DHS_ADMIN_USERNAME` / `DHS_ADMIN_PASSWORD` | `admin` / `admin12345` | Compte admin initial, créé uniquement si la table utilisateurs est vide. |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Adresse d'écoute du serveur. |
| `DHS_DATA_DIR` / `DHS_DB_PATH` | `./data` / `./data/dhs.sqlite` | Emplacement des médias, du SDK et de SQLite. |
| `DHS_ALLOW_PRIVATE_PROVIDERS` | `true` | Autorise les URL de fournisseurs sur réseau privé (Ollama/vLLM/TTS local). Les hôtes de métadonnées cloud sont toujours bloqués. |
| `DHS_PUBLIC_URL` | vide | URL de base utilisée dans les extraits d'intégration. |
| `LOG_LEVEL` | `info` | Niveau de log pino. |

## Limitations connues (v0.1)

- L'extraction PDF repose sur `pdftotext` (poppler) ou un petit fallback ; DOCX nécessite `unzip`. Convertissez les documents difficiles en Markdown.
- L'ASR est par lot (enregistrer → envoyer → transcrire) ; les partiels en streaming arrivent en v0.2.
- La recherche vectorielle est un cosinus sur des embeddings JSON dans SQLite — suffisant pour quelques milliers de chunks ; `sqlite-vec` / pgvector prévus.
- Testé entièrement sur Chromium. Firefox fonctionne avec ASR/TTS cloud ; Safari demande une vérification manuelle d'AudioWorklet et WebGL2.
- Un seul rôle admin, pas encore de journal d'audit.

## Sécurité

- Les clés API des fournisseurs sont chiffrées avec AES-256-GCM (`DHS_MASTER_KEY`) et renvoyées masquées (`****abcd`).
- Le navigateur ne reçoit jamais les identifiants des fournisseurs ; tous les appels passent par le serveur.
- Les clés d'intégration des agents sont stockées hachées, peuvent être restreintes par origine, limitées en débit et supprimées.
- Les téléversements sont limités en taille, vérifiés par type MIME et stockés sous des noms UUID ; `/media/` ne liste pas les répertoires.
- Activez HTTPS en production ; `NODE_ENV=production` rend les cookies `Secure`.
- Modèle de menace détaillé dans [SECURITY.md](./SECURITY.md).

## ❤️ Contribuer

Les issues et pull requests sont bienvenues ! Le plus utile est d'essayer de bout en bout et de nous dire où la boucle vocale, l'incrustation chroma ou le parcours admin bloque.

### Bonnes premières contributions

- **Nouveaux adaptateurs de fournisseurs** — un fichier dans `packages/core/src/providers/`, enregistré dans les presets de `packages/shared`.
- **Clips fond vert de démonstration** — courts, avec licence claire, pour `examples/`.
- **Documentation** — conseils de tournage, dépannage navigateur, recettes de déploiement.
- **Rapports de bug** — navigateur/OS, parcours, attendu, sortie console.

### Environnement de développement

```bash
pnpm install
pnpm --filter @dhs/shared build && pnpm --filter @dhs/core build
pnpm --filter @dhs/sdk build && pnpm --filter @dhs/web build && pnpm --filter @dhs/server build
pnpm test
```

## ❤️ Remerciements

Merci à toutes celles et ceux qui testent, ouvrent des issues, filment des clips de démo et envoient des PR.

<br>

## ⭐ Star History

> [!TIP]
> Si ce projet vous aide ou si son avenir vous intrigue, donnez-lui une Star. C'est le moteur de ce projet open source <3

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=tinyxinxin/digital-human-studio&type=Date)](https://star-history.com/#tinyxinxin/digital-human-studio&Date)

</div>

<div align="center">

_Pas de GPU. Pas de Python. Deux clips et une balise script._

</div>
