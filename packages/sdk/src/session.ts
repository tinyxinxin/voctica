export type SdkState = "idle" | "listening" | "thinking" | "speaking" | "error";
export type SdkEvent = "ready" | "state" | "asr" | "reasoning" | "reply" | "audio" | "error";

export interface VocticaOptions {
  /** Agent embed key (voc_...) or, in page mode, the agent id. */
  agentKey?: string;
  /** Standalone page mode: public agent id (no key needed). */
  agentId?: string;
  /** API base URL; defaults to the script's origin. */
  baseUrl?: string;
  /** Container element or selector for the avatar canvas. */
  mount?: HTMLElement | string;
  /** Show a text input for typing questions. */
  textInput?: boolean;
  /** Show captions. */
  captions?: boolean;
  /** UI language. */
  lang?: "zh" | "en";
  /** "bubble" = floating widget for embedding; "page" = full-screen standalone page. */
  mode?: "bubble" | "page";
  /** Position of the floating bubble. */
  position?: "bottom-right" | "bottom-left" | "inline";
  /** Custom theme colors. */
  theme?: { primary?: string; surface?: string; text?: string };
}

export interface AgentPublicConfig {
  id: string;
  name: string;
  greeting: string;
  thinkingMode?: boolean;
  showText?: boolean;
  textPosition?: "top" | "bottom" | "left" | "right";
  avatarPosition?: "top" | "center" | "bottom";
  inputMode?: "voice" | "text" | "both";
  pageTitle?: string;
  pageLogo?: string;
  avatar: {
    keyColor: string;
    chroma: { threshold?: number; feather?: number; despill?: number } | null;
    coverUrl: string | null;
    idle: string | null;
    talking: string | null;
  } | null;
  tts: { vendor: string; voice: string | null; speed: number } | null;
  asr: { vendor: string; language: string } | null;
}

export interface SessionResponse {
  sessionId: string;
  wsPath: string;
  agent: AgentPublicConfig;
}

export interface SessionClientOptions {
  baseUrl: string;
  wsUrl?: string;
  wsPath?: string;
  sessionId: string;
  onEvent: (event: Record<string, unknown>) => void;
  onBinary: (data: Uint8Array) => void;
  onError: (message: string) => void;
}

/** WebSocket session client with reconnect and JSON/binary framing. */
export class SessionClient {
  private ws: WebSocket | null = null;
  private closedByUser = false;
  private retry = 0;
  private queue: Array<Record<string, unknown>> = [];
  private opts: SessionClientOptions;

  constructor(opts: SessionClientOptions) {
    this.opts = opts;
    this.connect();
  }

  private connect(): void {
    const url = this.opts.wsUrl ?? this.opts.baseUrl.replace(/^http/, "ws") + (this.opts.wsPath ?? "");
    const ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      for (const msg of this.queue.splice(0)) ws.send(JSON.stringify(msg));
    };
    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) this.opts.onBinary(new Uint8Array(ev.data));
      else {
        try {
          this.opts.onEvent(JSON.parse(String(ev.data)));
        } catch {
          // ignore non-JSON frames
        }
      }
    };
    ws.onclose = () => {
      if (this.closedByUser) return;
      this.retry++;
      setTimeout(() => this.connect(), Math.min(30000, 1000 * 2 ** (this.retry - 1)));
    };
    ws.onerror = () => {
      this.opts.onError("connection_error");
    };
  }

  send(obj: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
    else this.queue.push(obj);
  }

  sendBinary(data: Uint8Array): void {
    if (this.ws && this.ws.readyState === 1) this.ws.send(data);
  }

  close(): void {
    this.closedByUser = true;
    this.ws?.close();
  }
}

export interface TtsChunk {
  data: Uint8Array;
  mime: string;
}

/** Plays queued TTS audio chunks sequentially and exposes whether audio is playing. */
export class AudioQueue {
  private ctx: AudioContext | null = null;
  private queue: Array<{ buffer: ArrayBuffer; mime: string }> = [];
  private playing = false;
  private source: AudioBufferSourceNode | null = null;
  private currentEnd = 0;
  private hasAudio = false;
  onChange: (playing: boolean) => void = () => {};
  private onEnded: () => void = () => {};

  private ensure(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    return this.ctx;
  }

  /** Resume the AudioContext after a user gesture (autoplay policy). */
  async ensureRunning(): Promise<void> {
    const ctx = this.ensure();
    if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);
  }

  async enqueue(data: Uint8Array, mime: string): Promise<void> {
    const ctx = this.ensure();
    if (ctx.state === "suspended") await ctx.resume();
    this.queue.push({ buffer: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, mime });
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.playing) return;
    const next = this.queue.shift();
    if (!next) {
      this.hasAudio = false;
      this.onChange(false);
      return;
    }
    this.playing = true;
    this.hasAudio = true;
    this.onChange(true);
    try {
      const buf = await this.ensure().decodeAudioData(next.buffer);
      const src = this.ensure().createBufferSource();
      src.buffer = buf;
      src.connect(this.ensure().destination);
      this.source = src;
      this.currentEnd = Date.now() + buf.duration * 1000;
      src.onended = () => {
        this.playing = false;
        this.source = null;
        void this.pump();
      };
      src.start();
    } catch (error) {
      this.playing = false;
      this.onEnded();
      void this.pump();
    }
  }

  stopAll(): void {
    this.queue = [];
    try {
      this.source?.stop();
    } catch {
      // ignore
    }
    this.source = null;
    this.playing = false;
    this.hasAudio = false;
    this.onChange(false);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get buffered(): boolean {
    return this.queue.length > 0;
  }
}
