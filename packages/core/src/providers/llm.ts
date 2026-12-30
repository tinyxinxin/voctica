import type { ChatDelta, ChatRequest, LlmProvider, ProviderConfig, TestResult } from "./types.js";

function headers(cfg: ProviderConfig): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (cfg.apiKey) h.authorization = `Bearer ${cfg.apiKey}`;
  if (cfg.extra) Object.assign(h, cfg.extra);
  return h;
}

function url(cfg: ProviderConfig, path: string): string {
  return `${(cfg.baseUrl || "").replace(/\/$/, "")}${path}`;
}

/** OpenAI-compatible chat completions with SSE streaming. */
export const openAiCompatibleLlm: LlmProvider = {
  async *chat(cfg, req: ChatRequest): AsyncIterable<ChatDelta> {
    const body: Record<string, unknown> = {
      model: req.model ?? cfg.defaultModel,
      messages: req.messages,
      temperature: req.temperature ?? 0.3,
      max_tokens: req.maxTokens ?? 800,
      stream: true
    };
    if (typeof req.enableThinking === "boolean") body.enable_thinking = req.enableThinking;
    const res = await fetch(url(cfg, "/chat/completions"), {
      method: "POST",
      headers: headers(cfg),
      body: JSON.stringify(body),
      signal: req.signal
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => "");
      throw new Error(`LLM request failed: HTTP ${res.status} ${text.slice(0, 200)}`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") {
          yield { content: "", done: true };
          return;
        }
        try {
          const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string; reasoning_content?: string }; finish_reason?: string }> };
          const choice = parsed.choices?.[0];
          const reasoning = choice?.delta?.reasoning_content;
          if (reasoning) yield { content: "", reasoning, done: false };
          const content = choice?.delta?.content;
          if (content) yield { content, done: false };
          if (choice?.finish_reason) {
            yield { content: "", done: true };
            return;
          }
        } catch {
          // ignore malformed keep-alive lines
        }
      }
    }
    yield { content: "", done: true };
  },

  async test(cfg): Promise<TestResult> {
    const started = Date.now();
    try {
      // A successful /models listing does NOT prove the key can generate: a
      // DashScope key in arrears still lists its models but every chat call
      // fails with Arrearage. So try a minimal real chat completion first and
      // surface the provider's error message verbatim.
      const res = await fetch(url(cfg, "/chat/completions"), {
        method: "POST",
        headers: headers(cfg),
        body: JSON.stringify({
          model: cfg.defaultModel,
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 8,
          stream: false
        })
      });
      if (res.ok) {
        const models = await this.listModels(cfg);
        return { ok: true, latencyMs: Date.now() - started, models };
      }
      const text = await res.text().catch(() => "");
      let detail = `HTTP ${res.status}`;
      try {
        const err = JSON.parse(text) as { error?: { message?: string; code?: string } };
        if (err.error?.message) detail = `HTTP ${res.status} ${err.error.code ? `[${err.error.code}] ` : ""}${err.error.message}`;
      } catch {
        if (text) detail += ` ${text.slice(0, 160)}`;
      }
      return { ok: false, latencyMs: Date.now() - started, error: detail };
    } catch (error) {
      return { ok: false, latencyMs: Date.now() - started, error: (error as Error).message };
    }
  },

  async listModels(cfg): Promise<string[]> {
    try {
      const res = await fetch(url(cfg, "/models"), { headers: headers(cfg) });
      if (!res.ok) return [];
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      return (data.data ?? []).map((m) => m.id ?? "").filter(Boolean);
    } catch {
      return [];
    }
  }
};

/** OpenAI-compatible embeddings (/embeddings). */
export const openAiCompatibleEmbedding = {
  async embed(cfg: ProviderConfig, texts: string[], model?: string): Promise<number[][]> {
    const out: number[][] = [];
    const batchSize = 64;
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const res = await fetch(url(cfg, "/embeddings"), {
        method: "POST",
        headers: headers(cfg),
        body: JSON.stringify({ model: model ?? cfg.defaultModel, input: batch })
      });
      if (!res.ok) throw new Error(`Embedding request failed: HTTP ${res.status}`);
      const data = (await res.json()) as { data?: Array<{ embedding?: number[]; index?: number }> };
      const rows = (data.data ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      for (const row of rows) out.push(row.embedding ?? []);
    }
    return out;
  }
};
