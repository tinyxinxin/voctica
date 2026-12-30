import { newId, openAiCompatibleEmbedding, openAiCompatibleLlm, maskSecret } from "@voctica/core";
import { LLM_PRESETS } from "@voctica/shared";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { getCtx, nowIso, row, rows } from "../ctx.js";
import { assertSafeProviderUrl, badRequest, notFound } from "../util.js";

interface LlmBody {
  id?: string;
  name?: string;
  kind?: string;
  providerType?: "chat" | "embedding";
  baseUrl?: string;
  apiKey?: string;
  defaultModel?: string;
  extra?: Record<string, string>;
}

function decryptKey(enc: string | null | undefined): string | undefined {
  if (!enc) return undefined;
  try {
    return getCtx().secrets.decrypt(enc);
  } catch {
    return undefined;
  }
}

function normalizeType(value: unknown): "chat" | "embedding" {
  return value === "embedding" ? "embedding" : "chat";
}

export function llmConfigFromRow(r: Record<string, any>) {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    baseUrl: r.base_url,
    apiKey: decryptKey(r.api_key_enc),
    defaultModel: r.default_model ?? undefined,
    extra: r.extra_json ? JSON.parse(r.extra_json) : undefined
  };
}

function publicRow(r: Record<string, any>) {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    type: r.provider_type ?? "chat",
    baseUrl: r.base_url,
    apiKey: r.api_key_enc ? maskSecret(decryptKey(r.api_key_enc)) : "",
    hasApiKey: Boolean(r.api_key_enc),
    defaultModel: r.default_model,
    createdAt: r.created_at
  };
}

export function registerLlmRoutes(app: FastifyInstance): void {
  app.get("/api/llm-providers/presets", async () => ({ presets: LLM_PRESETS }));

  app.get("/api/llm-providers", async (req) => {
    const type = (req.query as any)?.type;
    const all = rows<any>("SELECT * FROM llm_providers ORDER BY created_at");
    const filtered = type ? all.filter((r) => (r.provider_type ?? "chat") === type) : all;
    return { items: filtered.map(publicRow) };
  });

  app.post("/api/llm-providers", async (req, reply) => {
    const b = req.body as LlmBody;
    if (!b?.name || !b?.baseUrl) throw badRequest("name and baseUrl are required");
    assertSafeProviderUrl(b.baseUrl, config.allowPrivateProviders);
    const providerType = normalizeType(b.providerType);
    if (providerType === "embedding" && !b.defaultModel) throw badRequest("embedding providers need a default model (e.g. text-embedding-3-small)");
    const id = newId("llm");
    const now = nowIso();
    getCtx()
      .db.prepare("INSERT INTO llm_providers (id,name,kind,base_url,api_key_enc,default_model,extra_json,provider_type,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
      .run(id, b.name, b.kind ?? "openai-compatible", b.baseUrl.replace(/\/$/, ""), b.apiKey ? getCtx().secrets.encrypt(b.apiKey) : null, b.defaultModel ?? null, b.extra ? JSON.stringify(b.extra) : null, providerType, now, now);
    reply.code(201);
    return { id };
  });

  app.put("/api/llm-providers/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const b = req.body as LlmBody;
    const existing = row<any>("SELECT * FROM llm_providers WHERE id=?", [id]);
    if (!existing) throw notFound("llm provider not found");
    if (b.baseUrl) assertSafeProviderUrl(b.baseUrl, config.allowPrivateProviders);
    const apiKeyEnc = b.apiKey === undefined ? existing.api_key_enc : b.apiKey === "" ? null : getCtx().secrets.encrypt(b.apiKey);
    const providerType = b.providerType ? normalizeType(b.providerType) : existing.provider_type ?? "chat";
    getCtx()
      .db.prepare("UPDATE llm_providers SET name=?,kind=?,base_url=?,api_key_enc=?,default_model=?,extra_json=?,provider_type=?,updated_at=? WHERE id=?")
      .run(b.name ?? existing.name, b.kind ?? existing.kind, (b.baseUrl ?? existing.base_url).replace(/\/$/, ""), apiKeyEnc, b.defaultModel ?? existing.default_model, b.extra ? JSON.stringify(b.extra) : existing.extra_json, providerType, nowIso(), id);
    return { ok: true, type: providerType };
  });

  app.delete("/api/llm-providers/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const used = row<any>("SELECT id FROM agents WHERE llm_provider_id=? LIMIT 1", [id]);
    if (used) throw badRequest("provider is used by an agent; detach it first");
    const kbUsed = row<any>("SELECT id FROM knowledge_bases WHERE embedding_provider_id=? LIMIT 1", [id]);
    if (kbUsed) throw badRequest("provider is used by a knowledge base; detach it first");
    getCtx().db.prepare("DELETE FROM llm_providers WHERE id=?").run(id);
    return { ok: true };
  });

  app.post("/api/llm-providers/:id/test", async (req) => {
    const id = (req.params as { id: string }).id;
    const existing = row<any>("SELECT * FROM llm_providers WHERE id=?", [id]);
    if (!existing) throw notFound("llm provider not found");
    const cfg = llmConfigFromRow(existing);
    if ((existing.provider_type ?? "chat") === "embedding") {
      const started = Date.now();
      try {
        const vectors = await openAiCompatibleEmbedding.embed(cfg, ["connectivity test"], existing.default_model ?? cfg.defaultModel);
        return { ok: vectors.length > 0 && vectors[0].length > 0, latencyMs: Date.now() - started, dims: vectors[0]?.length ?? 0 };
      } catch (error) {
        return { ok: false, latencyMs: Date.now() - started, error: (error as Error).message };
      }
    }
    return openAiCompatibleLlm.test(cfg);
  });

  app.get("/api/llm-providers/:id/models", async (req) => {
    const id = (req.params as { id: string }).id;
    const existing = row<any>("SELECT * FROM llm_providers WHERE id=?", [id]);
    if (!existing) throw notFound("llm provider not found");
    let models = await openAiCompatibleLlm.listModels(llmConfigFromRow(existing));
    if ((existing.provider_type ?? "chat") === "embedding") {
      // Some gateways return both, some only embedding models; keep the list, let the UI show a hint.
      models = models;
    }
    return { models };
  });
}
