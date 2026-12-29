import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chunkText, newId, openAiCompatibleEmbedding, cosine } from "@voctica/core";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { getCtx, nowIso, row, rows } from "../ctx.js";
import { badRequest, notFound } from "../util.js";
import { extractText } from "../extract.js";

function embeddingsForRow(llmRow: Record<string, any>, kb: Record<string, any>) {
  const cfg = {
    id: llmRow.id,
    name: llmRow.name,
    kind: llmRow.kind,
    baseUrl: llmRow.base_url,
    apiKey: llmRow.api_key_enc ? getCtx().secrets.decrypt(llmRow.api_key_enc) : undefined,
    defaultModel: llmRow.default_model ?? undefined
  };
  return { cfg, model: kb.embedding_model ?? llmRow.default_model ?? "text-embedding-3-small" };
}

export async function embedTexts(kbId: string, texts: string[]): Promise<number[][]> {
  const kb = row<any>("SELECT * FROM knowledge_bases WHERE id=?", [kbId]);
  if (!kb) throw notFound("knowledge base not found");
  if (!kb.embedding_provider_id) throw badRequest("knowledge base has no embedding provider configured");
  const llm = row<any>("SELECT * FROM llm_providers WHERE id=?", [kb.embedding_provider_id]);
  if (!llm) throw badRequest("embedding provider not found");
  const { cfg, model } = embeddingsForRow(llm, kb);
  return openAiCompatibleEmbedding.embed(cfg, texts, model);
}

export async function indexDocument(kbId: string, docId: string, buffer: Buffer, mime: string, filename: string): Promise<void> {
  const db = getCtx().db;
  try {
    db.prepare("UPDATE documents SET status='parsing', error=NULL WHERE id=?").run(docId);
    const text = await extractText(buffer, mime, filename);
    if (!text.trim()) throw new Error("no text extracted");
    const kb = row<any>("SELECT * FROM knowledge_bases WHERE id=?", [kbId]);
    const pieces = chunkText(text, kb?.chunk_size ?? 800, kb?.overlap ?? 120);
    db.prepare("UPDATE documents SET status='indexing', chunk_count=? WHERE id=?").run(pieces.length, docId);
    db.prepare("DELETE FROM chunks WHERE doc_id=?").run(docId);
    let vectors: number[][] = [];
    try {
      vectors = await embedTexts(kbId, pieces.map((p) => p.content));
    } catch (error) {
      if (!String((error as Error).message).includes("no embedding provider")) throw error;
      vectors = [];
    }
    const insert = db.prepare("INSERT INTO chunks (id,doc_id,kb_id,ord,content,token_count,embedding_json) VALUES (?,?,?,?,?,?,?)");
    pieces.forEach((piece, i) => {
      insert.run(newId("chk"), docId, kbId, piece.ord, piece.content, Math.ceil(piece.content.length / 4), vectors[i] ? JSON.stringify(vectors[i]) : null);
    });
    db.prepare("UPDATE documents SET status='ready', error=NULL WHERE id=?").run(docId);
  } catch (error) {
    db.prepare("UPDATE documents SET status='failed', error=? WHERE id=?").run((error as Error).message.slice(0, 500), docId);
  }
}

export function registerKnowledgeRoutes(app: FastifyInstance): void {
  app.get("/api/knowledge-bases", async () => {
    const list = rows<any>("SELECT * FROM knowledge_bases ORDER BY created_at DESC");
    return {
      items: list.map((kb) => {
        const stats = row<any>("SELECT COUNT(*) AS docs, COALESCE(SUM(chunk_count),0) AS chunks FROM documents WHERE kb_id=?", [kb.id]);
        return {
          id: kb.id,
          name: kb.name,
          description: kb.description,
          embeddingProviderId: kb.embedding_provider_id,
          embeddingModel: kb.embedding_model,
          chunkSize: kb.chunk_size,
          overlap: kb.overlap,
          docs: stats?.docs ?? 0,
          chunks: stats?.chunks ?? 0,
          updatedAt: kb.updated_at
        };
      })
    };
  });

  app.post("/api/knowledge-bases", async (req, reply) => {
    const b = req.body as any;
    if (!b?.name) throw badRequest("name is required");
    const id = newId("kb");
    const now = nowIso();
    getCtx()
      .db.prepare("INSERT INTO knowledge_bases (id,name,description,embedding_provider_id,embedding_model,chunk_size,overlap,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id, b.name, b.description ?? null, b.embeddingProviderId ?? null, b.embeddingModel ?? null, b.chunkSize ?? 800, b.overlap ?? 120, now, now);
    reply.code(201);
    return { id };
  });

  app.put("/api/knowledge-bases/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    const b = req.body as any;
    const kb = row<any>("SELECT * FROM knowledge_bases WHERE id=?", [id]);
    if (!kb) throw notFound("knowledge base not found");
    getCtx()
      .db.prepare("UPDATE knowledge_bases SET name=?,description=?,embedding_provider_id=?,embedding_model=?,chunk_size=?,overlap=?,updated_at=? WHERE id=?")
      .run(b.name ?? kb.name, b.description ?? kb.description, b.embeddingProviderId ?? kb.embedding_provider_id, b.embeddingModel ?? kb.embedding_model, b.chunkSize ?? kb.chunk_size, b.overlap ?? kb.overlap, nowIso(), id);
    return { ok: true };
  });

  app.delete("/api/knowledge-bases/:id", async (req) => {
    const id = (req.params as { id: string }).id;
    getCtx().db.prepare("DELETE FROM knowledge_bases WHERE id=?").run(id);
    return { ok: true };
  });

  app.get("/api/knowledge-bases/:id/documents", async (req) => {
    const id = (req.params as { id: string }).id;
    const docs = rows<any>("SELECT id,name,mime,size_bytes,status,error,chunk_count,created_at FROM documents WHERE kb_id=? ORDER BY created_at DESC", [id]);
    return { items: docs.map((d) => ({ id: d.id, name: d.name, mime: d.mime, size: d.size_bytes, status: d.status, error: d.error, chunks: d.chunk_count, createdAt: d.created_at })) };
  });

  app.post("/api/knowledge-bases/:id/documents", async (req, reply) => {
    const kbId = (req.params as { id: string }).id;
    const kb = row<any>("SELECT * FROM knowledge_bases WHERE id=?", [kbId]);
    if (!kb) throw notFound("knowledge base not found");
    const file = await (req as any).file();
    if (!file) throw badRequest("multipart file field is required");
    const buffer = await file.toBuffer();
    if (buffer.length > 20 * 1024 * 1024) throw badRequest("file too large (max 20MB)");
    const docId = newId("doc");
    const now = nowIso();
    getCtx().db.prepare("INSERT INTO documents (id,kb_id,name,mime,size_bytes,status,created_at) VALUES (?,?,?,?,?,?,?)").run(docId, kbId, file.filename, file.mimetype, buffer.length, "pending", now);
    void indexDocument(kbId, docId, buffer, file.mimetype, file.filename);
    reply.code(201);
    return { id: docId, status: "pending" };
  });

  app.post("/api/knowledge-bases/:id/text", async (req, reply) => {
    const kbId = (req.params as { id: string }).id;
    const b = req.body as any;
    if (!b?.name || !b?.text) throw badRequest("name and text are required");
    const docId = newId("doc");
    getCtx().db.prepare("INSERT INTO documents (id,kb_id,name,mime,size_bytes,status,created_at) VALUES (?,?,?,?,?,?,?)").run(docId, kbId, b.name, "text/plain", Buffer.byteLength(b.text), "pending", nowIso());
    void indexDocument(kbId, docId, Buffer.from(b.text, "utf8"), "text/plain", b.name);
    reply.code(201);
    return { id: docId };
  });

  app.delete("/api/knowledge-bases/:id/documents/:docId", async (req) => {
    const { id, docId } = req.params as { id: string; docId: string };
    getCtx().db.prepare("DELETE FROM documents WHERE id=? AND kb_id=?").run(docId, id);
    return { ok: true };
  });

  app.post("/api/knowledge-bases/:id/search", async (req) => {
    const kbId = (req.params as { id: string }).id;
    const b = (req.body as any) ?? {};
    if (!b.query) throw badRequest("query is required");
    const started = Date.now();
    const [qvec] = await embedTexts(kbId, [b.query]);
    if (!qvec) throw badRequest("embedding failed");
    const chunks = rows<any>("SELECT c.id,c.doc_id,c.ord,c.content,c.embedding_json,d.name AS doc_name FROM chunks c JOIN documents d ON d.id=c.doc_id WHERE c.kb_id=? AND c.embedding_json IS NOT NULL", [kbId]);
    const hits = chunks
      .map((c) => ({ ...c, score: cosine(qvec, JSON.parse(c.embedding_json)) }))
      .filter((c) => c.score >= (b.threshold ?? 0.3))
      .sort((a, b2) => b2.score - a.score)
      .slice(0, b.topK ?? 5)
      .map((c) => ({ chunkId: c.id, docId: c.doc_id, docName: c.doc_name, ord: c.ord, content: c.content, score: c.score }));
    return { hits, tookMs: Date.now() - started };
  });
}
