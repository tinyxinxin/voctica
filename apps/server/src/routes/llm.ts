import { newId } from "@voctica/core";
import { maskSecret } from "@voctica/core";
import { LLM_PRESETS } from "@voctica/shared";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { getCtx, nowIso, row, rows } from "../ctx.js";
import { assertSafeProviderUrl, badRequest, notFound } from "../util.js";
import { openAiCompatibleLlm } from "@voctica/core";

interface LlmBody {
  id?: string;
  name?: string;
  kind?: string;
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

export function registerLlmRoutes(app: FastifyInstance): void {
  app.get("/api/llm-providers/presets", async () => ({ presets: LLM_PRESETS }));
  app.get("/api/llm-providers", async () => {
    const list = rows<any>("SELECT * FROM llm_providers ORDER BY created_at");
    return {
      items: list.map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind,
        baseUrl: r.base_url,
        apiKey: r.api_key_enc ? maskSecret(decryptKey(r.api_key_enc)) : "",
        hasApiKey: Boolean(r.api_key_enc),
        defaultModel: r.default_model,
        createdAt: r.created_at
      }))
    };
  });

  app.post("/api/llm-providers", async (req, reply) => {
    const b = req.body as LlmBody;
    if (!b?.name || !b?.baseUrl) throw badRequest("name and baseUrl are required");
    assertSafeProviderUrl(b.baseUrl, config.allowPrivateProviders);
    const id = newId("llm");
    const now = nowIso();
    getCtx()
      .db.prepare("INSERT INTO llm_providers (id,name,kind,base_url,api_key_enc,default_model,extra_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id, b.name, b.kind ?? "openai-compatible", b.baseUrl.replace(/\/$/, ""), b.apiKey ? getCtx().secrets.encrypt(b.apiKey) : null, b.defaultModel ?? null, b.extra ? JSON.stringify(b.extra) : null, now, now);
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
    getCtx()
      .db.prepare("UPDATE llm_providers SET name=?,kind=?,base_url=?,api_key_enc=?,default_model=?,extra_json=?,updated_at=? WHERE id=?")
      .run(b.name ?? existing.name, b.kind ?? existing.kind, (b.baseUrl ?? existing.base_url).replace(/\/$/, ""), apiKeyEnc, b.defaultModel ?? existing.default_model, b.extra ? JSON.stringify(b.extra) : existing.extra_json, nowIso(), id);
    return { ok: true };
  });

  app.delete("/api/llm-providers/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const used = row<any>("SELECT id FROM agents WHERE llm_provider_id=? LIMIT 1", [id]);
    if (used) throw badRequest("provider is used by an agent; detach it first");
    getCtx().db.prepare("DELETE FROM llm_providers WHERE id=?").run(id);
    return { ok: true };
  });

  app.post("/api/llm-providers/:id/test", async (req) => {
    const id = (req.params as { id: string }).id;
    const existing = row<any>("SELECT * FROM llm_providers WHERE id=?", [id]);
    if (!existing) throw notFound("llm provider not found");
    return openAiCompatibleLlm.test(llmConfigFromRow(existing));
  });

  app.get("/api/llm-providers/:id/models", async (req) => {
    const id = (req.params as { id: string }).id;
    const existing = row<any>("SELECT * FROM llm_providers WHERE id=?", [id]);
    if (!existing) throw notFound("llm provider not found");
    const models = await openAiCompatibleLlm.listModels(llmConfigFromRow(existing));
    return { models };
  });
}
