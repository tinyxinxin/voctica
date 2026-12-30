import { existsSync } from "node:fs";
import { resolve } from "node:path";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import websocket from "@fastify/websocket";
import { z } from "zod";
import { APP_NAME, APP_VERSION } from "@voctica/shared";
import { config } from "./config.js";
import { getCtx, nowIso, row } from "./ctx.js";
import { SESSION_COOKIE, createSession, destroySession, ensureBootstrapAdmin, getSession } from "./auth.js";
import { verifyPassword } from "./password.js";
import { HttpError } from "./util.js";
import { registerLlmRoutes } from "./routes/llm.js";
import { registerVoiceRoutes } from "./routes/voice.js";
import { registerKnowledgeRoutes } from "./routes/knowledge.js";
import { registerAvatarRoutes } from "./routes/avatar.js";
import { registerAgentRoutes } from "./routes/agent.js";
import { registerRuntimeRoutes, registerSessionSocket } from "./routes/runtime.js";

const PUBLIC_PATHS = [/^\/healthz$/, /^\/api\/auth\/login$/, /^\/api\/auth\/logout$/, /^\/api\/v1\//, /^\/media\//, /^\/sdk\//, /^\/embed\//, /^\/chat\//, /^\/assets\//, /^\/embed-static\//];

async function main(): Promise<void> {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? "info", redact: ["req.headers.authorization", "req.headers.cookie"] }, trustProxy: true });
  await app.register(cookie);
  await app.register(cors, { origin: true, credentials: true });
  await app.register(multipart, { limits: { fileSize: 120 * 1024 * 1024, files: 4 } });
  await app.register(websocket);
  // Be lenient with empty bodies: some clients send POST + application/json with no payload.
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
    const text = String(body ?? "").trim();
    if (!text) return done(null, {});
    try {
      done(null, JSON.parse(text));
    } catch (error) {
      (error as any).statusCode = 400;
      done(error as Error, undefined);
    }
  });
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, _body, done) => done(null, {}));
  getCtx();
  ensureBootstrapAdmin();

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof HttpError) return reply.code(error.status).send({ error: error.code, message: error.message });
    if ((error as any).statusCode === 413) return reply.code(413).send({ error: "payload_too_large", message: "File is too large" });
    const message = (error as Error).message ?? "internal error";
    if (!(error as any).statusCode || (error as any).statusCode >= 500) app.log.error(error);
    return reply.code((error as any).statusCode ?? 500).send({ error: "error", message });
  });

  app.addHook("preHandler", async (req, reply) => {
    const url = req.raw.url ?? "";
    const path = url.split("?")[0];
    if (PUBLIC_PATHS.some((re) => re.test(path))) return;
    // The admin SPA shell and its static files are public; only /api/* is protected.
    if (req.method === "GET" && !path.startsWith("/api/")) return;
    if (req.method === "OPTIONS") return;
    const token = req.cookies[SESSION_COOKIE];
    if (!getSession(token)) {
      reply.code(401).send({ error: "unauthorized", message: "Login required" });
    }
  });

  app.get("/healthz", async () => ({ ok: true, name: APP_NAME, version: APP_VERSION }));

  // ---- Auth ----
  app.post("/api/auth/login", async (req, reply) => {
    const body = z.object({ username: z.string(), password: z.string() }).safeParse(req.body);
    if (!body.success) throw new HttpError(400, "bad_request", "username and password are required");
    const user = row<any>("SELECT * FROM users WHERE username=?", [body.data.username]);
    if (!user || !verifyPassword(body.data.password, user.password_hash)) throw new HttpError(401, "invalid_credentials", "Invalid username or password");
    const token = createSession(user.id);
    reply.setCookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: config.isProd, path: "/", maxAge: 7 * 24 * 3600 });
    return { ok: true, user: { id: user.id, username: user.username, role: user.role } };
  });

  app.post("/api/auth/logout", async (req, reply) => {
    destroySession(req.cookies[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/api/me", async (req) => {
    const s = getSession(req.cookies[SESSION_COOKIE]);
    const user = s ? row<any>("SELECT id,username,role FROM users WHERE id=?", [s.userId]) : null;
    return { user: user ? { id: user.id, username: user.username, role: user.role } : null };
  });

  app.post("/api/auth/change-password", async (req) => {
    const s = getSession(req.cookies[SESSION_COOKIE]);
    const body = req.body as any;
    if (!s) throw new HttpError(401, "unauthorized", "Login required");
    const user = row<any>("SELECT * FROM users WHERE id=?", [s.userId]);
    if (!user || !verifyPassword(body.oldPassword ?? "", user.password_hash)) throw new HttpError(400, "bad_old_password", "Current password is incorrect");
    if (!body.newPassword || String(body.newPassword).length < 8) throw new HttpError(400, "weak_password", "New password must be at least 8 characters");
    const { hashPassword } = await import("./password.js");
    getCtx().db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(hashPassword(body.newPassword), user.id);
    return { ok: true };
  });

  registerLlmRoutes(app);
  registerVoiceRoutes(app);
  registerKnowledgeRoutes(app);
  registerAvatarRoutes(app);
  registerAgentRoutes(app);
  registerRuntimeRoutes(app);
  registerSessionSocket(app);

  // ---- Static: SDK bundle ----
  const sdkDir = resolve(process.cwd(), "public", "sdk");
  const altSdkDir = resolve(process.cwd(), "..", "..", "packages", "sdk", "dist");
  const sdkRoot = existsSync(sdkDir) ? sdkDir : altSdkDir;
  if (existsSync(sdkRoot)) {
    await app.register(fastifyStatic, { root: sdkRoot, prefix: "/sdk/", decorateReply: false });
  }
  // ---- Standalone embed page ----
  await app.register(fastifyStatic, { root: resolve(process.cwd(), "public"), prefix: "/embed-static/", decorateReply: true });
  app.get("/embed/:key", async (_req, reply) => {
    const html = resolve(process.cwd(), "public", "embed.html");
    if (!existsSync(html)) return reply.code(500).send("embed page missing");
    return reply.type("text/html; charset=utf-8").sendFile("embed.html", resolve(process.cwd(), "public"));
  });
  // ---- Standalone page (chat) mode: /chat/:agentId ----
  app.get("/chat/:id", async (_req, reply) => {
    const html = resolve(process.cwd(), "public", "chat.html");
    if (!existsSync(html)) return reply.code(500).send("chat page missing");
    return reply.type("text/html; charset=utf-8").sendFile("chat.html", resolve(process.cwd(), "public"));
  });

  // ---- Static: media uploads ----
  const mediaRoot = resolve(config.dataDir, "media");
  if (existsSync(mediaRoot)) {
    await app.register(fastifyStatic, { root: mediaRoot, prefix: "/media/", decorateReply: false, wildcard: false });
  }
  // ---- Static: web admin build (if built) ----
  const webDist = resolve(config.webDist);
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist, prefix: "/", decorateReply: false, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      const url = req.raw.url ?? "/";
      if (url.startsWith("/api/") || url.startsWith("/media/") || url.startsWith("/healthz")) return reply.code(404).send({ error: "not_found" });
      if (req.method === "GET") return reply.sendFile("index.html");
      return reply.code(404).send({ error: "not_found" });
    });
  }

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`${APP_NAME} ${APP_VERSION} listening on :${config.port}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
