export const APP_NAME = "Digital Human Studio";
export const APP_VERSION = "0.1.0";

export type ProviderKind = "llm" | "embedding" | "tts" | "asr";
export type AvatarAssetKind = "idle" | "talking" | "cover";
export type DocStatus = "pending" | "parsing" | "indexing" | "ready" | "failed";
export type AgentStatus = "draft" | "published";

export const LLM_PRESETS = [
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", kind: "openai-compatible" },
  { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", kind: "openai-compatible" },
  { id: "dashscope", label: "通义千问 / DashScope", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", kind: "openai-compatible" },
  { id: "moonshot", label: "Kimi / Moonshot", baseUrl: "https://api.moonshot.cn/v1", kind: "openai-compatible" },
  { id: "zhipu", label: "智谱 GLM", baseUrl: "https://open.bigmodel.cn/api/paas/v4", kind: "openai-compatible" },
  { id: "siliconflow", label: "SiliconFlow", baseUrl: "https://api.siliconflow.cn/v1", kind: "openai-compatible" },
  { id: "volcengine", label: "火山方舟", baseUrl: "https://ark.cn-beijing.volces.com/api/v3", kind: "openai-compatible" },
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", kind: "openai-compatible" },
  { id: "ollama", label: "Ollama (本地)", baseUrl: "http://127.0.0.1:11434/v1", kind: "openai-compatible" },
  { id: "vllm", label: "vLLM (本地)", baseUrl: "http://127.0.0.1:8000/v1", kind: "openai-compatible" },
  { id: "lmstudio", label: "LM Studio (本地)", baseUrl: "http://127.0.0.1:1234/v1", kind: "openai-compatible" }
] as const;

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
