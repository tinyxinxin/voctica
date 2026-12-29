# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable && apt-get update && apt-get install -y --no-install-recommends ffmpeg poppler-utils unzip && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json vitest.config.ts ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @voctica/shared build && pnpm --filter @voctica/core build && pnpm --filter @voctica/sdk build && pnpm --filter @voctica/web build && pnpm --filter @voctica/server build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
RUN corepack enable && apt-get update && apt-get install -y --no-install-recommends ffmpeg poppler-utils unzip && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/core ./packages/core
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/packages/sdk ./packages/sdk
COPY --from=build /app/apps/server ./apps/server
COPY --from=build /app/apps/web/dist ./apps/web/dist
WORKDIR /app/apps/server
RUN mkdir -p /app/apps/server/public/sdk && cp -r /app/packages/sdk/dist/* /app/apps/server/public/sdk/ 2>/dev/null || true
EXPOSE 3000
VOLUME ["/app/data"]
HEALTHCHECK --interval=15s --timeout=3s CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
