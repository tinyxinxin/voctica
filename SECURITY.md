# Security

Digital Human Studio handles API keys for paid model/voice providers and runs code that processes user-uploaded media. Report issues privately via GitHub Security → Report a vulnerability.

## Secrets

- Provider credentials are encrypted at rest with AES-256-GCM (`DHS_MASTER_KEY`, hashed to a 32-byte key). API responses only return a masked form (`****abcd`).
- Never commit `.env`; the repo ignores it. Rotate `DHS_MASTER_KEY` invalidates all stored credentials, so re-enter them after rotation.
- Agent embed keys are stored as SHA-256 hashes, are shown once, can be restricted to an origin allowlist, and rate-limited per key.
- Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.

## Network

- Provider base URLs are validated: only `http`/`https`, cloud metadata hosts blocked. Private/loopback addresses are allowed only when `DHS_ALLOW_PRIVATE_PROVIDERS=true` (needed for local Ollama/vLLM/TTS/ASR).
- The browser SDK never receives provider credentials; all model and voice calls go through the server.

## Uploads

- Maximum 120 MB per request (100 MB per video recommended), MIME sniffing, media stored under random names in `data/media`.
- ffprobe/ffmpeg run as child processes on uploaded files; keep them patched. PDF/DOCX extraction shells out to `pdftotext` and `unzip` when available.

## Known gaps (v0.1)

- No audit log of admin actions yet.
- No per-IP rate limiting on the admin API.
- Single admin role.
- Model outputs are not moderated; put your own content policy in the system prompt and review before public deployment.
