import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { SecretBox, openDatabase } from "@voctica/core";
import { config, mediaDir, uploadsDir } from "./config.js";

export interface Ctx {
  db: DatabaseSync;
  secrets: SecretBox;
}

let ctx: Ctx | null = null;

export function getCtx(): Ctx {
  if (!ctx) {
    mkdirSync(config.dataDir, { recursive: true });
    mkdirSync(mediaDir(), { recursive: true });
    mkdirSync(uploadsDir(), { recursive: true });
    ctx = { db: openDatabase(config.dbPath), secrets: new SecretBox(config.masterKey) };
  }
  return ctx;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function row<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T | undefined {
  return getCtx().db.prepare(sql).get(...(params as never[])) as T | undefined;
}

export function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
  return getCtx().db.prepare(sql).all(...(params as never[])) as T[];
}

export function run(sql: string, params: unknown[] = []): void {
  getCtx().db.prepare(sql).run(...(params as never[]));
}
