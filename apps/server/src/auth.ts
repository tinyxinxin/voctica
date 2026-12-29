import { randomBytes } from "node:crypto";
import { newId, sha256Hex } from "@voctica/core";
import { config } from "./config.js";
import { getCtx, nowIso, row } from "./ctx.js";
import { hashPassword } from "./password.js";

export const SESSION_COOKIE = "voctica_session";
const sessions = new Map<string, { userId: string; createdAt: number }>();

export function ensureBootstrapAdmin(): void {
  const existing = row<{ id: string }>("SELECT id FROM users LIMIT 1");
  if (existing) return;
  const id = newId("usr");
  getCtx()
    .db.prepare("INSERT INTO users (id, username, password_hash, role, created_at) VALUES (?,?,?,?,?)")
    .run(id, config.adminUsername, hashPassword(config.adminPassword), "admin", nowIso());
  console.log(`[voctica] bootstrap admin created: ${config.adminUsername} (change VOCTICA_ADMIN_PASSWORD)`);
}

export function createSession(userId: string): string {
  const token = randomBytes(32).toString("base64url");
  sessions.set(token, { userId, createdAt: Date.now() });
  return token;
}

export function getSession(token: string | undefined): { userId: string } | null {
  if (!token) return null;
  const s = sessions.get(token);
  if (!s) return null;
  if (Date.now() - s.createdAt > 7 * 24 * 3600 * 1000) {
    sessions.delete(token);
    return null;
  }
  return { userId: s.userId };
}

export function destroySession(token: string | undefined): void {
  if (token) sessions.delete(token);
}

export function generateAgentKey(): { plain: string; hash: string; prefix: string } {
  const plain = `voc_${randomBytes(24).toString("base64url")}`;
  return { plain, hash: sha256Hex(plain), prefix: plain.slice(0, 10) };
}
