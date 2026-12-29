# Contributing

The fastest way to help is to try it end to end and report where the voice loop, chroma key or admin flow breaks.

## Good first contributions

- **New provider adapters** — add a file under `packages/core/src/providers/` (LLM, embedding, TTS, ASR) and register it in the voice/LLM preset lists in `packages/shared`.
- **Demo green-screen assets** — short, permissively licensed clips for `examples/`.
- **Docs** — avatar recording tips, troubleshooting for browsers, deployment recipes.
- **Bug reports** — browser/OS, what you clicked, what you expected, console output.

## Development

```bash
pnpm install
pnpm --filter @voctica/shared build && pnpm --filter @voctica/core build
pnpm --filter @voctica/sdk build && pnpm --filter @voctica/web build && pnpm --filter @voctica/server build
pnpm test
```

## Pull requests

- One concern per PR; add or update a test for logic changes.
- Never commit real API keys or private recordings.
- Media/asset contributions must include the license and consent for the person shown.
