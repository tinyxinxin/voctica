import { execFileSync } from "node:child_process";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { newId } from "@voctica/core";
import type { FastifyInstance } from "fastify";
import { config, mediaDir } from "../config.js";
import { getCtx, nowIso, row, rows } from "../ctx.js";
import { badRequest, notFound } from "../util.js";

interface Probe {
  width: number;
  height: number;
  durationMs: number;
  fps: number;
  codec: string;
  hasAudio: boolean;
}

export function probeVideo(path: string): Probe {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,avg_frame_rate,codec_name:format=duration", "-show_entries", "stream=codec_type", "-of", "json", path],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }
  );
  const data = JSON.parse(out) as { streams?: Array<{ width?: number; height?: number; avg_frame_rate?: string; codec_name?: string; codec_type?: string }>; format?: { duration?: string } };
  const v = data.streams?.find((s) => s.codec_type === "video");
  if (!v || !v.width || !v.height) throw new Error("no video stream found");
  const [n, d] = (v.avg_frame_rate ?? "0/1").split("/").map(Number);
  return {
    width: v.width,
    height: v.height,
    durationMs: Math.round(Number(data.format?.duration ?? 0) * 1000),
    fps: d ? n / d : 0,
    codec: v.codec_name ?? "unknown",
    hasAudio: (data.streams ?? []).some((s) => s.codec_type === "audio")
  };
}

/**
 * Transcodes to browser-friendly H.264/yuv420p MP4 with faststart. Target size is
 * the probe's own dimensions (no scaling); invalid colour space is normalized.
 */
export function transcodeToMp4(input: string, output: string): void {
  execFileSync(
    "ffmpeg",
    ["-y", "-i", input, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "20", "-movflags", "+faststart", "-maxrate", "8M", "-bufsize", "16M", output],
    { stdio: "ignore", maxBuffer: 8 * 1024 * 1024 }
  );
}

function avatarRow(a: any) {
  const assets = rows<any>("SELECT * FROM avatar_assets WHERE avatar_id=? ORDER BY created_at", [a.id]);
  const byKind = (k: string) => assets.find((x) => x.kind === k);
  return {
    id: a.id,
    name: a.name,
    description: a.description,
    coverUrl: a.cover_path ? `/media/${a.cover_path}` : null,
    keyColor: a.key_color,
    chroma: a.chroma_json ? JSON.parse(a.chroma_json) : null,
    idle: byKind("idle") ? assetDto(byKind("idle")) : null,
    talking: byKind("talking") ? assetDto(byKind("talking")) : null,
    createdAt: a.created_at
  };
}

function assetDto(r: any) {
  return { url: `/media/${r.path}`, width: r.width, height: r.height, durationMs: r.duration_ms, fps: r.fps, codec: r.codec, size: r.size_bytes };
}

function saveAsset(avatarId: string, kind: "idle" | "talking" | "cover", relPath: string, probe?: Probe, size = 0): void {
  // Replace existing asset of the same kind
  const existing = row<any>("SELECT * FROM avatar_assets WHERE avatar_id=? AND kind=?", [avatarId, kind]);
  if (existing) {
    getCtx().db.prepare("DELETE FROM avatar_assets WHERE id=?").run(existing.id);
  }
  getCtx()
    .db.prepare("INSERT INTO avatar_assets (id,avatar_id,kind,path,width,height,duration_ms,fps,codec,size_bytes,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .run(newId("ast"), avatarId, kind, relPath, probe?.width ?? null, probe?.height ?? null, probe?.durationMs ?? null, probe?.fps ?? null, probe?.codec ?? null, size, nowIso());
}

export function registerAvatarRoutes(app: FastifyInstance): void {
  app.get("/api/avatars", async () => ({ items: rows<any>("SELECT * FROM avatars ORDER BY created_at DESC").map(avatarRow) }));

  app.post("/api/avatars", async (req, reply) => {
    const b = req.body as any;
    if (!b?.name) throw badRequest("name is required");
    const id = newId("avt");
    const now = nowIso();
    getCtx().db.prepare("INSERT INTO avatars (id,name,description,key_color,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(id, b.name, b.description ?? null, b.keyColor ?? "#00B140", now, now);
    reply.code(201);
    return { id };
  });

  app.put("/api/avatars/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const b = req.body as any;
    const a = row<any>("SELECT * FROM avatars WHERE id=?", [id]);
    if (!a) throw notFound("avatar not found");
    getCtx().db.prepare("UPDATE avatars SET name=?,description=?,key_color=?,chroma_json=?,updated_at=? WHERE id=?").run(b.name ?? a.name, b.description ?? a.description, b.keyColor ?? a.key_color, b.chroma ? JSON.stringify(b.chroma) : a.chroma_json, nowIso(), id);
    return { ok: true };
  });

  app.delete("/api/avatars/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const used = row<any>("SELECT id FROM agents WHERE avatar_id=? LIMIT 1", [id]);
    if (used) throw badRequest("avatar is used by an agent; detach it first");
    getCtx().db.prepare("DELETE FROM avatars WHERE id=?").run(id);
    return { ok: true };
  });

  /** Upload idle/talking video (multipart field "file") or cover image (kind=cover). */
  app.post("/api/avatars/:id/assets", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const avatar = row<any>("SELECT * FROM avatars WHERE id=?", [id]);
    if (!avatar) throw notFound("avatar not found");
    const parts = (req as any).parts();
    const dir = join(mediaDir(), "avatars", id);
    mkdirSync(dir, { recursive: true });
    let kind = "";
    const saved: string[] = [];
    const errors: string[] = [];
    for await (const part of parts) {
      if (part.type === "field") {
        if (part.fieldname === "kind") kind = String(part.value);
        continue;
      }
      const buffer = await part.toBuffer();
      if (!["idle", "talking", "cover"].includes(kind)) {
        errors.push(`unknown asset kind: ${kind}`);
        continue;
      }
      const assetKind = kind as "idle" | "talking" | "cover";
      const safeName = `${kind}-${newId()}`;
      const ext = kind === "cover" ? (part.mimetype.includes("png") ? "png" : "jpg") : "mp4";
      const tmp = join(dir, `${safeName}.upload`);
      const out = join(dir, `${safeName}.${ext}`);
      writeFileSync(tmp, buffer);
      try {
        if (kind === "cover") {
          // normalize cover via ffmpeg to jpg
          execFileSync("ffmpeg", ["-y", "-i", tmp, "-frames:v", "1", out], { stdio: "ignore" });
          unlinkSync(tmp);
          saveAsset(id, assetKind, `avatars/${id}/${safeName}.${ext}`, undefined, buffer.length);
          getCtx().db.prepare("UPDATE avatars SET cover_path=?, updated_at=? WHERE id=?").run(`avatars/${id}/${safeName}.${ext}`, nowIso(), id);
          saved.push("cover");
        } else {
          const probe = probeVideo(tmp);
          transcodeToMp4(tmp, out);
          unlinkSync(tmp);
          const probeOut = probeVideo(out);
          // Resolution must be identical between idle and talking.
          const other = row<any>("SELECT * FROM avatar_assets WHERE avatar_id=? AND kind=? AND kind IN ('idle','talking')", [id, kind === "idle" ? "talking" : "idle"]);
          if (other && (other.width !== probeOut.width || other.height !== probeOut.height)) {
            errors.push(`resolution mismatch: ${kind} is ${probeOut.width}x${probeOut.height}, the other asset is ${other.width}x${other.height}`);
            unlinkSync(out);
            continue;
          }
          saveAsset(id, assetKind, `avatars/${id}/${safeName}.${ext}`, probeOut, buffer.length);
          saved.push(kind);
        }
      } catch (error) {
        errors.push((error as Error).message);
        try { unlinkSync(tmp); } catch { /* ignore */ }
      }
    }
    getCtx().db.prepare("UPDATE avatars SET updated_at=? WHERE id=?").run(nowIso(), id);
    reply.code(errors.length ? 422 : 201);
    return { saved, errors };
  });

  app.get("/api/avatars/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const a = row<any>("SELECT * FROM avatars WHERE id=?", [id]);
    if (!a) throw notFound("avatar not found");
    return avatarRow(a);
  });
}
