export interface ProviderConfig {
  id: string;
  name: string;
  kind: string;
  baseUrl: string;
  apiKey?: string;
  region?: string;
  defaultModel?: string;
  defaultVoice?: string;
  extra?: Record<string, string>;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatDelta {
  content: string;
  /** Reasoning / chain-of-thought text (never spoken by TTS). */
  reasoning?: string;
  done?: boolean;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  /**
   * Send `enable_thinking` to the provider. Used by DashScope-compatible
   * endpoints (e.g. qwen3.6-plus) where thinking is toggled per request.
   */
  enableThinking?: boolean;
}

export interface TestResult {
  ok: boolean;
  latencyMs?: number;
  models?: string[];
  voices?: string[];
  error?: string;
}

export interface Voice {
  id: string;
  name: string;
  language?: string;
  gender?: string;
}

export interface TtsRequest {
  text: string;
  voice?: string;
  model?: string;
  speed?: number;
  format?: "mp3" | "wav" | "opus" | "pcm";
}

export interface AudioChunk {
  data: Uint8Array;
  mime: string;
}

export interface AsrResult {
  text: string;
}

export interface LlmProvider {
  chat(cfg: ProviderConfig, req: ChatRequest): AsyncIterable<ChatDelta>;
  test(cfg: ProviderConfig): Promise<TestResult>;
  listModels(cfg: ProviderConfig): Promise<string[]>;
}

export interface EmbeddingProvider {
  embed(cfg: ProviderConfig, texts: string[], model?: string): Promise<number[][]>;
}

export interface TtsProvider {
  synthesize(cfg: ProviderConfig, req: TtsRequest): Promise<AudioChunk>;
  voices?(cfg: ProviderConfig): Promise<Voice[]>;
  test?(cfg: ProviderConfig): Promise<TestResult>;
}

export interface AsrProvider {
  transcribe(cfg: ProviderConfig, audio: Uint8Array, mime: string, opts: { language?: string; model?: string }): Promise<AsrResult>;
  test?(cfg: ProviderConfig): Promise<TestResult>;
}

/** Splits streamed text into sentence-ish segments so TTS can start early. */
export async function* splitSentences(chunks: AsyncIterable<ChatDelta>): AsyncGenerator<{ sentence: string; done: boolean }> {
  let buffer = "";
  const boundary = /[。！？!?\n]|[.](?=\s|$)/;
  for await (const chunk of chunks) {
    buffer += chunk.content;
    let match: RegExpExecArray | null;
    while ((match = boundary.exec(buffer)) !== null) {
      const idx = match.index + match[0].length;
      const sentence = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx);
      if (sentence) yield { sentence, done: false };
    }
    if (chunk.done) break;
  }
  if (buffer.trim()) yield { sentence: buffer.trim(), done: true };
}
