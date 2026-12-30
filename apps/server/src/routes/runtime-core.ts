import {
  buildContext,
  cosine,
  openAiCompatibleLlm,
  openAiTts,
  edgeTts,
  localHttpTts,
  splitSentences,
  type ChatMessage,
  type ProviderConfig,
  type SearchHit
} from "@voctica/core";
import { getCtx, row, rows } from "../ctx.js";

export interface RuntimeAgent {
  id: string;
  name: string;
  status: string;
  llm: ProviderConfig | null;
  model: string | null;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  avatarId: string | null;
  tts: { cfg: ProviderConfig; voice: string | null; speed: number } | null;
  asr: { id: string; name: string; kind: string; vendor: string; baseUrl: string; apiKey?: string; defaultModel?: string } | null;
  asrLanguage: string;
  greeting: string;
  fallbackText: string;
  topK: number;
  scoreThreshold: number;
  kbIds: string[];
  maxTurns: number;
  citations: boolean;
  /** Send enable_thinking to the LLM; reasoning is shown as text, never spoken. */
  thinkingMode: boolean;
  showText: boolean;
  textPosition: string;
  avatarPosition: string;
  inputMode: string;
  pageTitle: string;
  pageLogo: string;
}

function decrypt(enc: string | null): string | undefined {
  if (!enc) return undefined;
  try {
    return getCtx().secrets.decrypt(enc);
  } catch {
    return undefined;
  }
}

export function loadRuntimeAgent(id: string): RuntimeAgent | null {
  const a = row<any>("SELECT * FROM agents WHERE id=?", [id]);
  if (!a) return null;
  const llmRow = a.llm_provider_id ? row<any>("SELECT * FROM llm_providers WHERE id=?", [a.llm_provider_id]) : null;
  const ttsRow = a.tts_provider_id ? row<any>("SELECT * FROM voice_providers WHERE id=?", [a.tts_provider_id]) : null;
  const asrRow = a.asr_provider_id ? row<any>("SELECT * FROM voice_providers WHERE id=?", [a.asr_provider_id]) : null;
  return {
    id: a.id,
    name: a.name,
    status: a.status,
    llm: llmRow
      ? {
          id: llmRow.id,
          name: llmRow.name,
          kind: llmRow.kind,
          baseUrl: llmRow.base_url,
          apiKey: decrypt(llmRow.api_key_enc),
          defaultModel: llmRow.default_model ?? undefined,
          extra: llmRow.extra_json ? JSON.parse(llmRow.extra_json) : undefined
        }
      : null,
    model: a.model,
    systemPrompt: a.system_prompt ?? "",
    temperature: a.temperature,
    maxTokens: a.max_tokens,
    avatarId: a.avatar_id,
    tts: ttsRow
      ? {
          cfg: {
            id: ttsRow.id,
            name: ttsRow.name,
            kind: ttsRow.vendor,
            baseUrl: ttsRow.base_url ?? "",
            apiKey: decrypt(ttsRow.credential_enc),
            region: ttsRow.region ?? undefined,
            defaultVoice: ttsRow.default_voice ?? undefined,
            defaultModel: ttsRow.default_model ?? undefined,
            extra: { vendor: ttsRow.vendor }
          },
          voice: a.tts_voice,
          speed: a.tts_speed
        }
      : null,
    asr: asrRow
      ? {
          id: asrRow.id,
          name: asrRow.name,
          kind: asrRow.vendor,
          vendor: asrRow.vendor,
          baseUrl: asrRow.base_url ?? "",
          apiKey: decrypt(asrRow.credential_enc),
          defaultModel: asrRow.default_model ?? undefined
        }
      : null,
    asrLanguage: a.asr_language,
    greeting: a.greeting ?? "",
    fallbackText: a.fallback_text ?? "",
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
    pageLogo: a.page_logo ?? ""
  };
}

/** Retrieves knowledge snippets across the agent's linked knowledge bases. */
export async function retrieve(agent: RuntimeAgent, query: string): Promise<SearchHit[]> {
  if (agent.kbIds.length === 0 || !agent.llm) return [];
  const { openAiCompatibleEmbedding } = await import("@voctica/core");
  const hits: SearchHit[] = [];
  for (const kbId of agent.kbIds) {
    const kb = row<any>("SELECT * FROM knowledge_bases WHERE id=?", [kbId]);
    if (!kb || !kb.embedding_provider_id) continue;
    const emb = row<any>("SELECT * FROM llm_providers WHERE id=?", [kb.embedding_provider_id]);
    if (!emb) continue;
    const cfg: ProviderConfig = {
      id: emb.id,
      name: emb.name,
      kind: emb.kind,
      baseUrl: emb.base_url,
      apiKey: decrypt(emb.api_key_enc),
      defaultModel: emb.default_model ?? undefined
    };
    const [qvec] = await openAiCompatibleEmbedding.embed(cfg, [query], kb.embedding_model ?? emb.default_model ?? "text-embedding-3-small");
    if (!qvec) continue;
    const chunks = rows<any>(
      "SELECT c.id,c.doc_id,c.ord,c.content,c.embedding_json,d.name AS doc_name FROM chunks c JOIN documents d ON d.id=c.doc_id WHERE c.kb_id=? AND c.embedding_json IS NOT NULL",
      [kbId]
    );
    for (const c of chunks) {
      const score = cosine(qvec, JSON.parse(c.embedding_json));
      if (score >= agent.scoreThreshold) hits.push({ chunkId: c.id, docId: c.doc_id, docName: c.doc_name, ord: c.ord, content: c.content, score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, agent.topK);
}

export function buildMessages(agent: RuntimeAgent, hits: SearchHit[], history: ChatMessage[], question: string): ChatMessage[] {
  let system = agent.systemPrompt || `你是${agent.name}，用简洁、友好的中文回答。`;
  if (hits.length > 0) {
    system += `\n\n请优先根据以下资料回答；资料不足时如实说明。回答末尾用 [来源: 文档名] 标注引用的文档。\n\n${buildContext(hits)}`;
  } else if (agent.fallbackText) {
    system += `\n\n若无法回答，请直接说：「${agent.fallbackText}」`;
  }
  return [{ role: "system", content: system }, ...history.slice(-agent.maxTurns * 2), { role: "user", content: question }];
}

/**
 * Streams the answer: reasoning deltas are forwarded as `reasoning` events
 * (text only — never sent to TTS), content deltas are split into sentences and
 * synthesized one sentence at a time.
 */
export async function* answerStream(
  agent: RuntimeAgent,
  messages: ChatMessage[],
  signal?: AbortSignal
): AsyncGenerator<{ type: "reasoning" | "delta" | "sentence" | "audio" | "done"; text?: string; audio?: { data: Uint8Array; mime: string }; error?: string }> {
  if (!agent.llm) throw new Error("agent has no LLM provider configured");
  const deltas = openAiCompatibleLlm.chat(agent.llm, {
    messages,
    model: agent.model ?? undefined,
    temperature: agent.temperature,
    maxTokens: agent.maxTokens,
    signal,
    enableThinking: agent.thinkingMode
  });
  let buffer = "";
  const boundary = /[。！？!?\n]|[.](?=\s|$)/;
  const flush = async function* (force: boolean): AsyncGenerator<any> {
    let match: RegExpExecArray | null;
    while ((match = boundary.exec(buffer)) !== null) {
      const idx = match.index + match[0].length;
      const sentence = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx);
      if (sentence) yield* emitSentence(sentence);
    }
    if (force && buffer.trim()) {
      const sentence = buffer.trim();
      buffer = "";
      yield* emitSentence(sentence);
    }
  };
  const emitSentence = async function* (sentence: string): AsyncGenerator<any> {
    yield { type: "delta", text: sentence };
    if (agent.tts) {
      try {
        const chunk = await synthesize(agent.tts, sentence);
        if (chunk) yield { type: "audio", text: sentence, audio: { data: chunk.data, mime: chunk.mime } };
      } catch (error) {
        yield { type: "audio", text: sentence, error: (error as Error).message };
      }
    }
  };
  for await (const d of deltas) {
    // Reasoning text is only surfaced when the agent opted into thinking mode.
    // With thinking off some models still emit reasoning_content internally; it
    // is dropped here and is never part of the spoken / captioned text.
    if (d.reasoning && agent.thinkingMode) yield { type: "reasoning", text: d.reasoning };
    if (d.content) {
      buffer += d.content;
      yield* flush(false);
    }
    if (d.done) break;
  }
  yield* flush(true);
  yield { type: "done" };
}

export async function synthesize(tts: NonNullable<RuntimeAgent["tts"]>, text: string) {
  const { cfg } = tts;
  const vendor = cfg.extra?.vendor ?? cfg.kind;
  const provider = vendor === "edge" ? edgeTts : vendor === "local-http" ? localHttpTts : openAiTts;
  return provider.synthesize(cfg, { text, voice: tts.voice ?? cfg.defaultVoice, speed: tts.speed });
}
