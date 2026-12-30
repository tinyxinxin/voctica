import type { AsrProvider, AudioChunk, ProviderConfig, TestResult, TtsProvider, Voice } from "./types.js";

function authHeader(cfg: ProviderConfig): Record<string, string> {
  return cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {};
}

/** OpenAI-compatible speech synthesis (/audio/speech). */
export const openAiTts: TtsProvider = {
  async synthesize(cfg, req): Promise<AudioChunk> {
    const format = req.format ?? "mp3";
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/audio/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeader(cfg) },
      body: JSON.stringify({
        model: req.model ?? cfg.defaultModel ?? "tts-1",
        input: req.text,
        voice: req.voice ?? cfg.defaultVoice ?? "alloy",
        speed: req.speed ?? 1.0,
        response_format: format
      })
    });
    if (!res.ok) throw new Error(`TTS failed: HTTP ${res.status}`);
    return { data: new Uint8Array(await res.arrayBuffer()), mime: format === "mp3" ? "audio/mpeg" : `audio/${format}` };
  },
  async test(cfg): Promise<TestResult> {
    const started = Date.now();
    try {
      await this.synthesize(cfg, { text: "你好", voice: cfg.defaultVoice });
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  },
  async voices(): Promise<Voice[]> {
    return ["alloy", "echo", "fable", "onyx", "nova", "shimmer"].map((v) => ({ id: v, name: v }));
  }
};

/** Edge TTS through the free Microsoft Edge read-aloud service (via msedge-tts). */
export const edgeTts: TtsProvider = {
  async synthesize(cfg, req): Promise<AudioChunk> {
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
    const voice = req.voice || cfg.defaultVoice || "zh-CN-XiaoxiaoNeural";
    const localeMatch = voice.match(/^([a-z]{2,3}-[A-Za-z]{2,4})-/);
    const voiceLocale = localeMatch ? localeMatch[1] : "zh-CN";
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { voiceLocale });
      const ratePercent = Math.round(((req.speed ?? 1) - 1) * 100);
      const opts = ratePercent !== 0 ? { rate: ratePercent } : undefined;
      const { audioStream } = tts.toStream(req.text, opts as any);
      const chunks: Buffer[] = [];
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Edge TTS timeout")), 30000);
        audioStream.on("data", (c: Buffer) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        audioStream.on("end", () => { clearTimeout(timer); resolve(); });
        audioStream.on("error", (e: Error) => { clearTimeout(timer); reject(e); });
      });
      const buf = Buffer.concat(chunks);
      if (buf.length === 0) throw new Error("Edge TTS returned no audio");
      return { data: new Uint8Array(buf), mime: "audio/mpeg" };
    } finally {
      try { tts.close(); } catch { /* ignore */ }
    }
  },
  async test(cfg): Promise<TestResult> {
    const started = Date.now();
    try {
      await this.synthesize(cfg, { text: "你好" });
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  },
  async voices(): Promise<Voice[]> {
    return [
      { id: "zh-CN-XiaoxiaoNeural", name: "晓晓 (中文女声)", language: "zh-CN", gender: "female" },
      { id: "zh-CN-YunxiNeural", name: "云希 (中文男声)", language: "zh-CN", gender: "male" },
      { id: "zh-CN-XiaoyiNeural", name: "晓伊 (中文女声)", language: "zh-CN", gender: "female" },
      { id: "en-US-AriaNeural", name: "Aria (English female)", language: "en-US", gender: "female" },
      { id: "en-US-GuyNeural", name: "Guy (English male)", language: "en-US", gender: "male" }
    ];
  }
};

/** Local HTTP TTS adapter: POST {baseUrl}/tts with JSON {text, voice, speed}, expects audio bytes. */
export const localHttpTts: TtsProvider = {
  async synthesize(cfg, req): Promise<AudioChunk> {
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/tts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: req.text, voice: req.voice ?? cfg.defaultVoice, speed: req.speed ?? 1 })
    });
    if (!res.ok) throw new Error(`Local TTS failed: HTTP ${res.status}`);
    const mime = res.headers.get("content-type") ?? "audio/wav";
    return { data: new Uint8Array(await res.arrayBuffer()), mime };
  }
};

/** OpenAI-compatible transcription (/audio/transcriptions, multipart). */
export const openAiAsr: AsrProvider = {
  async transcribe(cfg, audio, mime, opts): Promise<{ text: string }> {
    const form = new FormData();
    const ext = mime.includes("wav") ? "wav" : mime.includes("ogg") ? "ogg" : mime.includes("webm") ? "webm" : "mp3";
    form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), `audio.${ext}`);
    form.append("model", opts.model ?? cfg.defaultModel ?? "whisper-1");
    if (opts.language) form.append("language", opts.language);
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/audio/transcriptions`, {
      method: "POST",
      headers: authHeader(cfg),
      body: form
    });
    if (!res.ok) throw new Error(`ASR failed: HTTP ${res.status}`);
    const data = (await res.json()) as { text?: string };
    return { text: data.text ?? "" };
  },
  async test(cfg): Promise<TestResult> {
    return { ok: Boolean(cfg.baseUrl), latencyMs: 0 };
  }
};

/** Local HTTP ASR adapter: POST {baseUrl}/asr multipart file=audio, returns {text}. */
export const localHttpAsr: AsrProvider = {
  async transcribe(cfg, audio, mime): Promise<{ text: string }> {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), "audio.wav");
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/asr`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`Local ASR failed: HTTP ${res.status}`);
    const data = (await res.json()) as { text?: string };
    return { text: data.text ?? "" };
  }
};
