import { newId, sha256Hex } from "@voctica/core";
import type { FastifyInstance } from "fastify";
import { getCtx, nowIso, row, rows } from "../ctx.js";
import { badRequest, notFound } from "../util.js";
import { generateAgentKey } from "../auth.js";

function agentDto(a: any) {
  return {
    id: a.id,
    name: a.name,
    description: a.description,
    status: a.status,
    llmProviderId: a.llm_provider_id,
    model: a.model,
    systemPrompt: a.system_prompt,
    temperature: a.temperature,
    maxTokens: a.max_tokens,
    avatarId: a.avatar_id,
    ttsProviderId: a.tts_provider_id,
    ttsVoice: a.tts_voice,
    ttsSpeed: a.tts_speed,
    asrProviderId: a.asr_provider_id,
    asrLanguage: a.asr_language,
    greeting: a.greeting,
    fallbackText: a.fallback_text,
    topK: a.top_k,
    scoreThreshold: a.score_threshold,
    kbIds: JSON.parse(a.kb_ids_json ?? "[]"),
    maxTurns: a.max_turns,
    citations: Boolean(a.citations),
    thinkingMode: Boolean(a.thinking_mode),
    showText: a.show_text === undefined ? true : Boolean(a.show_text),
    textPosition: a.text_position ?? "bottom",
    avatarPosition: a.avatar_position ?? "center",
    inputMode: a.input_mode ?? "both",
    pageTitle: a.page_title ?? "",
    pageLogo: a.page_logo ?? "",
    createdAt: a.created_at,
    updatedAt: a.updated_at
  };
}

export function registerAgentRoutes(app: FastifyInstance): void {
  app.get("/api/agents", async () => ({ items: rows<any>("SELECT * FROM agents ORDER BY created_at DESC").map(agentDto) }));

  app.get("/api/agents/:id", async (req) => {
    const a = row<any>("SELECT * FROM agents WHERE id=?", [(req.params as any).id]);
    if (!a) throw notFound("agent not found");
    return agentDto(a);
  });

  app.post("/api/agents", async (req, reply) => {
    const b = req.body as any;
    if (!b?.name) throw badRequest("name is required");
    const id = newId("agt");
    const now = nowIso();
    getCtx()
      .db.prepare(
        `INSERT INTO agents (id,name,description,status,llm_provider_id,model,system_prompt,temperature,max_tokens,avatar_id,tts_provider_id,tts_voice,tts_speed,asr_provider_id,asr_language,greeting,fallback_text,top_k,score_threshold,kb_ids_json,max_turns,citations,thinking_mode,show_text,text_position,avatar_position,input_mode,page_title,page_logo,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(id, b.name, b.description ?? null, "draft", b.llmProviderId ?? null, b.model ?? null, b.systemPrompt ?? "", b.temperature ?? 0.3, b.maxTokens ?? 800, b.avatarId ?? null, b.ttsProviderId ?? null, b.ttsVoice ?? null, b.ttsSpeed ?? 1.0, b.asrProviderId ?? null, b.asrLanguage ?? "zh", b.greeting ?? "", b.fallbackText ?? "", b.topK ?? 5, b.scoreThreshold ?? 0.3, JSON.stringify(b.kbIds ?? []), b.maxTurns ?? 8, b.citations === false ? 0 : 1, b.thinkingMode ? 1 : 0, b.showText === false ? 0 : 1, b.textPosition ?? "bottom", b.avatarPosition ?? "center", b.inputMode ?? "both", b.pageTitle ?? "", b.pageLogo ?? "", now, now);
    reply.code(201);
    return { id };
  });

  app.put("/api/agents/:id", async (req) => {
    const id = (req.params as any).id;
    const a = row<any>("SELECT * FROM agents WHERE id=?", [id]);
    if (!a) throw notFound("agent not found");
    const b = req.body as any;
    getCtx()
      .db.prepare(
        `UPDATE agents SET name=?,description=?,llm_provider_id=?,model=?,system_prompt=?,temperature=?,max_tokens=?,avatar_id=?,tts_provider_id=?,tts_voice=?,tts_speed=?,asr_provider_id=?,asr_language=?,greeting=?,fallback_text=?,top_k=?,score_threshold=?,kb_ids_json=?,max_turns=?,citations=?,thinking_mode=?,show_text=?,text_position=?,avatar_position=?,input_mode=?,page_title=?,page_logo=?,updated_at=? WHERE id=?`
      )
      .run(
        b.name ?? a.name, b.description ?? a.description, b.llmProviderId ?? a.llm_provider_id, b.model ?? a.model, b.systemPrompt ?? a.system_prompt,
        b.temperature ?? a.temperature, b.maxTokens ?? a.max_tokens, b.avatarId ?? a.avatar_id, b.ttsProviderId ?? a.tts_provider_id,
        b.ttsVoice ?? a.tts_voice, b.ttsSpeed ?? a.tts_speed, b.asrProviderId ?? a.asr_provider_id, b.asrLanguage ?? a.asr_language,
        b.greeting ?? a.greeting, b.fallbackText ?? a.fallback_text, b.topK ?? a.top_k, b.scoreThreshold ?? a.score_threshold,
        b.kbIds ? JSON.stringify(b.kbIds) : a.kb_ids_json, b.maxTurns ?? a.max_turns, b.citations === undefined ? a.citations : b.citations ? 1 : 0,
        b.thinkingMode === undefined ? a.thinking_mode : b.thinkingMode ? 1 : 0,
        b.showText === undefined ? a.show_text : b.showText ? 1 : 0,
        b.textPosition ?? a.text_position, b.avatarPosition ?? a.avatar_position, b.inputMode ?? a.input_mode,
        b.pageTitle ?? a.page_title, b.pageLogo ?? a.page_logo, nowIso(), id
      );
    return { ok: true };
  });

  app.delete("/api/agents/:id", async (req) => {
    getCtx().db.prepare("DELETE FROM agents WHERE id=?").run((req.params as any).id);
    return { ok: true };
  });

  app.post("/api/agents/:id/publish", async (req) => {
    const id = (req.params as any).id;
    const a = row<any>("SELECT * FROM agents WHERE id=?", [id]);
    if (!a) throw notFound("agent not found");
    if (!a.llm_provider_id) throw badRequest("configure an LLM provider before publishing");
    getCtx().db.prepare("UPDATE agents SET status='published', updated_at=? WHERE id=?").run(nowIso(), id);
    return { ok: true };
  });

  app.post("/api/agents/:id/unpublish", async (req) => {
    getCtx().db.prepare("UPDATE agents SET status='draft', updated_at=? WHERE id=?").run(nowIso(), (req.params as any).id);
    return { ok: true };
  });

  // ---- Embed keys ----
  app.get("/api/agents/:id/keys", async (req) => {
    const id = (req.params as any).id;
    const keys = rows<any>("SELECT * FROM agent_keys WHERE agent_id=? ORDER BY created_at DESC", [id]);
    return { items: keys.map((k) => ({ id: k.id, prefix: k.key_prefix, origins: JSON.parse(k.origins_json ?? "[]"), rateLimitPerMin: k.rate_limit_per_min, enabled: Boolean(k.enabled), createdAt: k.created_at, lastUsedAt: k.last_used_at })) };
  });

  app.post("/api/agents/:id/keys", async (req, reply) => {
    const id = (req.params as any).id;
    const a = row<any>("SELECT * FROM agents WHERE id=?", [id]);
    if (!a) throw notFound("agent not found");
    const b = (req.body as any) ?? {};
    const key = generateAgentKey();
    const keyId = newId("akey");
    getCtx()
      .db.prepare("INSERT INTO agent_keys (id,agent_id,key_hash,key_prefix,origins_json,rate_limit_per_min,enabled,created_at) VALUES (?,?,?,?,?,?,1,?)")
      .run(keyId, id, key.hash, key.prefix, JSON.stringify(b.origins ?? []), b.rateLimitPerMin ?? 30, nowIso());
    reply.code(201);
    return { id: keyId, key: key.plain, prefix: key.prefix, notice: "store this key now; it will not be shown again" };
  });

  app.delete("/api/agents/:id/keys/:keyId", async (req) => {
    const { id, keyId } = req.params as any;
    getCtx().db.prepare("DELETE FROM agent_keys WHERE id=? AND agent_id=?").run(keyId, id);
    return { ok: true };
  });
}
