export const APP_NAME = "Voctica";
export const APP_VERSION = "0.1.0";

export type ProviderKind = "llm" | "embedding" | "tts" | "asr";
/** A model provider is either used for conversation (chat) or for vectorising knowledge (embedding). */
export type LlmProviderType = "chat" | "embedding";
export type AvatarAssetKind = "idle" | "talking" | "cover";
export type DocStatus = "pending" | "parsing" | "indexing" | "ready" | "failed";
export type AgentStatus = "draft" | "published";

export const LLM_PRESETS = [
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true },
  { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: false },
  { id: "dashscope", label: "通义千问 / DashScope", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true },
  { id: "moonshot", label: "Kimi / Moonshot", baseUrl: "https://api.moonshot.cn/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: false },
  { id: "zhipu", label: "智谱 GLM", baseUrl: "https://open.bigmodel.cn/api/paas/v4", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true },
  { id: "siliconflow", label: "SiliconFlow", baseUrl: "https://api.siliconflow.cn/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true },
  { id: "volcengine", label: "火山方舟", baseUrl: "https://ark.cn-beijing.volces.com/api/v3", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true },
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: false },
  { id: "ollama", label: "Ollama (本地)", baseUrl: "http://127.0.0.1:11434/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true },
  { id: "vllm", label: "vLLM (本地)", baseUrl: "http://127.0.0.1:8000/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true },
  { id: "lmstudio", label: "LM Studio (本地)", baseUrl: "http://127.0.0.1:1234/v1", kind: "openai-compatible", supportsChat: true, supportsEmbedding: true }
] as const;

/** Suggested model names shown as gentle hints while configuring each type. */
export const LLM_CHAT_MODEL_HINTS = ["gpt-4o-mini", "deepseek-chat", "qwen-plus", "glm-4-flash", "qwen2.5:7b"];
export const LLM_EMBEDDING_MODEL_HINTS = ["text-embedding-3-small", "bge-m3", "nomic-embed-text", "qwen3-embedding", "text-embedding-ada-002"];

export const TTS_PRESETS = [
  { id: "openai-tts", label: "OpenAI 兼容 TTS", vendor: "openai", baseUrl: "https://api.openai.com/v1" },
  { id: "edge-tts", label: "Edge TTS (免费)", vendor: "edge", baseUrl: "" },
  { id: "browser-tts", label: "浏览器 speechSynthesis", vendor: "browser", baseUrl: "" },
  { id: "local-http-tts", label: "本地 HTTP TTS (CosyVoice/GPT-SoVITS 等)", vendor: "local-http", baseUrl: "http://127.0.0.1:9880" }
] as const;

export const ASR_PRESETS = [
  { id: "openai-asr", label: "OpenAI 兼容 Whisper", vendor: "openai", baseUrl: "https://api.openai.com/v1" },
  { id: "browser-asr", label: "浏览器 SpeechRecognition", vendor: "browser", baseUrl: "" },
  { id: "local-http-asr", label: "本地 HTTP ASR (FunASR/SenseVoice 等)", vendor: "local-http", baseUrl: "http://127.0.0.1:10095" }
] as const;

export const DEFAULT_GREETING = "你好，我是你的数字人助手，有什么可以帮你？";
export const DEFAULT_FALLBACK = "抱歉，我在知识库里没有找到相关内容，换个问法试试？";
export const OPENAI_COMPAT_DEFAULTS = {
  ttsModel: "tts-1",
  whisperModel: "whisper-1",
  embeddingModel: "text-embedding-3-small"
};
