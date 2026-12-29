import { newId } from "@voctica/core";
import { maskSecret } from "@voctica/core";
import { ASR_PRESETS, TTS_PRESETS } from "@voctica/shared";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { getCtx, nowIso, row, rows } from "../ctx.js";
import { assertSafeProviderUrl, badRequest, notFound } from "../util.js";

export function voiceConfigFromRow(r: Record<string, any>) {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    vendor: r.vendor,
    baseUrl: r.base_url ?? "",
    apiKey: r.credential_enc ? getCtx().secrets.decrypt(r.credential_enc) : undefined,
    region: r.region ?? undefined,
    defaultVoice: r.default_voice ?? undefined,
    defaultModel: r.default_model ?? undefined,
    sampleRate: r.sample_rate
  };
}

function publicVoiceRow(r: Record<string, any>) {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    vendor: r.vendor,
    baseUrl: r.base_url,
    credential: r.credential_enc ? maskSecret(getCtx().secrets.decrypt(r.credential_enc)) : "",
    hasCredential: Boolean(r.credential_enc),
    region: r.region,
    defaultVoice: r.default_voice,
    defaultModel: r.default_model,
    sampleRate: r.sample_rate,
    createdAt: r.created_at
  };
}

export function registerVoiceRoutes(app: FastifyInstance): void {
  app.get("/api/voice-providers/presets", async () => ({ tts: TTS_PRESETS, asr: ASR_PRESETS }));

  app.get("/api/voice-providers", async () => {
    const list = rows<any>("SELECT * FROM voice_providers ORDER BY kind, created_at");
    return { items: list.map(publicVoiceRow) };
  });

  app.post("/api/voice-providers", async (req, reply) => {
    const b = req.body as any;
    if (!b?.name || !b?.kind || !["tts", "asr"].includes(b.kind)) throw badRequest("name and kind (tts|asr) are required");
    if (!b.vendor) throw badRequest("vendor is required");
    if (b.baseUrl) assertSafeProviderUrl(b.baseUrl, config.allowPrivateProviders);
    const id = newId("voice");
    const now = nowIso();
    getCtx()
      .db.prepare(
        "INSERT INTO voice_providers (id,name,kind,vendor,base_url,credential_enc,region,default_voice,default_model,sample_rate,capabilities_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
      )
      .run(id, b.name, b.kind, b.vendor, b.baseUrl ?? null, b.credential ? getCtx().secrets.encrypt(b.credential) : null, b.region ?? null, b.defaultVoice ?? null, b.defaultModel ?? null, b.sampleRate ?? 16000, b.capabilities ? JSON.stringify(b.capabilities) : null, now, now);
    reply.code(201);
    return { id };
  });

  app.put("/api/voice-providers/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const b = req.body as any;
    const existing = row<any>("SELECT * FROM voice_providers WHERE id=?", [id]);
    if (!existing) throw notFound("voice provider not found");
    if (b.baseUrl) assertSafeProviderUrl(b.baseUrl, config.allowPrivateProviders);
    const credEnc = b.credential === undefined ? existing.credential_enc : b.credential === "" ? null : getCtx().secrets.encrypt(b.credential);
    getCtx()
      .db.prepare(
        "UPDATE voice_providers SET name=?,kind=?,vendor=?,base_url=?,credential_enc=?,region=?,default_voice=?,default_model=?,sample_rate=?,capabilities_json=?,updated_at=? WHERE id=?"
      )
      .run(b.name ?? existing.name, b.kind ?? existing.kind, b.vendor ?? existing.vendor, b.baseUrl ?? existing.base_url, credEnc, b.region ?? existing.region, b.defaultVoice ?? existing.default_voice, b.defaultModel ?? existing.default_model, b.sampleRate ?? existing.sample_rate, b.capabilities ? JSON.stringify(b.capabilities) : existing.capabilities_json, nowIso(), id);
    return { ok: true };
  });

  app.delete("/api/voice-providers/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    getCtx().db.prepare("DELETE FROM voice_providers WHERE id=?").run(id);
    return { ok: true };
  });

  app.post("/api/voice-providers/:id/test", async (req) => {
    const id = (req.params as { id: string }).id;
    const existing = row<any>("SELECT * FROM voice_providers WHERE id=?", [id]);
    if (!existing) throw notFound("voice provider not found");
    const cfg = voiceConfigFromRow(existing);
    if (existing.vendor === "browser") return { ok: true, note: "browser voices are provided by the client browser" };
    if (existing.kind === "tts") {
      const { openAiTts, edgeTts, localHttpTts } = await import("@voctica/core");
      const provider = existing.vendor === "openai" ? openAiTts : existing.vendor === "edge" ? edgeTts : localHttpTts;
      return provider.test ? provider.test(cfg) : { ok: Boolean(cfg.baseUrl) };
    }
    return { ok: Boolean(cfg.baseUrl), note: "ASR test requires an audio sample; use POST /api/asr/test with a file" };
  });

  app.get("/api/voice-providers/:id/voices", async (req) => {
    const id = (req.params as { id: string }).id;
    const existing = row<any>("SELECT * FROM voice_providers WHERE id=?", [id]);
    if (!existing) throw notFound("voice provider not found");
    if (existing.kind !== "tts") return { items: [] };
    const { openAiTts, edgeTts } = await import("@voctica/core");
    const provider = existing.vendor === "edge" ? edgeTts : existing.vendor === "openai" ? openAiTts : null;
    const voices = provider?.voices ? await provider.voices(voiceConfigFromRow(existing)) : [];
    return { items: voices };
  });
}
