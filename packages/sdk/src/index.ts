import { ChromaKeyRenderer } from "./chroma.js";
import { AvatarPlayer } from "./avatar.js";
import { SessionClient, AudioQueue, type AgentPublicConfig, type DigitalHumanOptions, type SdkEvent, type SdkState, type SessionResponse } from "./session.js";
import { createMicRecorder } from "./mic.js";

interface UILabels {
  placeholder: string;
  listening: string;
  thinking: string;
  speaking: string;
  startMic: string;
  stopMic: string;
  send: string;
  interrupt: string;
  error: string;
}

const LABELS: Record<string, UILabels> = {
  zh: { placeholder: "输入问题，或点击麦克风说话", listening: "正在听…", thinking: "思考中…", speaking: "说话中…", startMic: "按住说话", stopMic: "松开结束", send: "发送", interrupt: "打断", error: "出错了，请重试" },
  en: { placeholder: "Type a question or tap the mic", listening: "Listening…", thinking: "Thinking…", speaking: "Speaking…", startMic: "Hold to talk", stopMic: "Release to send", send: "Send", interrupt: "Interrupt", error: "Something went wrong" }
};

export class DigitalHuman {
  private opts: DigitalHumanOptions;
  private root: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private captions!: HTMLElement;
  private statusEl!: HTMLElement;
  private input!: HTMLInputElement;
  private micBtn!: HTMLButtonElement;
  private interruptBtn!: HTMLButtonElement;
  private renderer!: ChromaKeyRenderer;
  private avatar!: AvatarPlayer;
  private session!: SessionClient;
  private audio!: AudioQueue;
  private state: SdkState = "idle";
  private listeners = new Map<SdkEvent, Array<(payload: unknown) => void>>();
  private labels: UILabels;
  private talkingTimer = 0;
  private recording: { stop: () => Promise<Blob>; cancel: () => void } | null = null;
  private agent!: AgentPublicConfig;
  private speakingUntil = 0;

  constructor(opts: DigitalHumanOptions) {
    this.opts = opts;
    this.labels = LABELS[opts.lang ?? "zh"] ?? LABELS.zh;
    const mount = typeof opts.mount === "string" ? (document.querySelector(opts.mount) as HTMLElement | null) : opts.mount;
    this.root = document.createElement("div");
    this.root.className = "dhs-root";
    this.root.dataset.position = opts.position ?? "bottom-right";
    this.root.innerHTML = `
      <style>
        .dhs-root{position:fixed;right:20px;bottom:20px;width:360px;max-width:calc(100vw - 24px);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Segoe UI",Helvetica,Arial,sans-serif;z-index:2147483000}
        .dhs-root[data-position="bottom-left"]{left:20px;right:auto}
        .dhs-root[data-position="inline"]{position:relative;right:auto;bottom:auto;left:auto;z-index:auto;width:100%}
        .dhs-card{background:var(--dhs-surface,#1a1a1a);color:var(--dhs-text,#f4f6f8);border-radius:12px;overflow:hidden;box-shadow:0 8px 28px rgba(0,0,0,.28)}
        .dhs-stage{position:relative;width:100%;aspect-ratio:9/16;max-height:70vh;background:radial-gradient(circle at 50% 30%,rgba(255,255,255,.07),transparent 70%)}
        .dhs-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
        .dhs-caption{position:absolute;left:12px;right:12px;bottom:12px;padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.58);font-size:14px;line-height:1.5;max-height:42%;overflow:auto;white-space:pre-wrap}
        .dhs-caption:empty{display:none}
        .dhs-status{position:absolute;left:12px;top:12px;padding:3px 10px;border-radius:999px;background:rgba(0,0,0,.55);font-size:12px}
        .dhs-status:empty{display:none}
        .dhs-bar{display:flex;gap:8px;padding:10px;align-items:center;background:var(--dhs-surface,#1a1a1a)}
        .dhs-bar input{flex:1;min-width:0;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:inherit;font-size:14px;outline:none}
        .dhs-bar input:focus{border-color:var(--dhs-primary,#00c29a);box-shadow:0 0 0 2px rgba(0,194,154,.18)}
        .dhs-bar button{padding:9px 12px;border-radius:8px;border:0;cursor:pointer;font-size:14px;background:var(--dhs-primary,#00c29a);color:#fff}
        .dhs-bar button:hover{filter:brightness(1.06)}
        .dhs-bar button.dhs-secondary{background:rgba(255,255,255,.14)}
        .dhs-bar button:disabled{opacity:.45;cursor:not-allowed}
      </style>
      <div class="dhs-card">
        <div class="dhs-stage">
          <canvas></canvas>
          <div class="dhs-status"></div>
          <div class="dhs-caption"></div>
        </div>
        <div class="dhs-bar">
          <button class="dhs-mic" type="button">${this.labels.startMic}</button>
          <button class="dhs-interrupt dhs-secondary" type="button" style="display:none">${this.labels.interrupt}</button>
          <input type="text" placeholder="${this.labels.placeholder}" />
          <button class="dhs-send" type="button">${this.labels.send}</button>
        </div>
      </div>`;
    (mount ?? document.body).appendChild(this.root);
    this.canvas = this.root.querySelector("canvas") as HTMLCanvasElement;
    this.captions = this.root.querySelector(".dhs-caption") as HTMLElement;
    this.statusEl = this.root.querySelector(".dhs-status") as HTMLElement;
    this.input = this.root.querySelector("input") as HTMLInputElement;
    this.micBtn = this.root.querySelector(".dhs-mic") as HTMLButtonElement;
    this.interruptBtn = this.root.querySelector(".dhs-interrupt") as HTMLButtonElement;
    if (opts.theme) {
      this.root.style.setProperty("--dhs-primary", opts.theme.primary ?? "#00c29a");
      this.root.style.setProperty("--dhs-surface", opts.theme.surface ?? "#1a1a1a");
      this.root.style.setProperty("--dhs-text", opts.theme.text ?? "#f4f6f8");
    }
    if (opts.textInput === false) this.input.style.display = "none";
    this.bindEvents();
  }

  on(event: SdkEvent, cb: (payload: unknown) => void): this {
    const list = this.listeners.get(event) ?? [];
    list.push(cb);
    this.listeners.set(event, list);
    return this;
  }

  private emit(event: SdkEvent, payload?: unknown): void {
    for (const cb of this.listeners.get(event) ?? []) cb(payload);
  }

  private setState(state: SdkState): void {
    this.state = state;
    const label = state === "listening" ? this.labels.listening : state === "thinking" ? this.labels.thinking : state === "speaking" ? this.labels.speaking : state === "error" ? this.labels.error : "";
    this.statusEl.textContent = label;
    this.emit("state", state);
  }

  private baseUrl(): string {
    return (this.opts.baseUrl ?? location.origin).replace(/\/$/, "");
  }

  async start(): Promise<void> {
    const res = await fetch(`${this.baseUrl()}/api/v1/session`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: this.opts.agentKey, origin: location.origin }) });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as any).error ?? `session_error_${res.status}`);
    }
    const data = (await res.json()) as SessionResponse;
    this.agent = data.agent;
    const av = data.agent.avatar;
    this.avatar = new AvatarPlayer(this.root.querySelector(".dhs-stage") as HTMLElement, { idle: av?.idle ?? null, talking: av?.talking ?? null, coverUrl: av?.coverUrl ?? null });
    this.renderer = new ChromaKeyRenderer(this.canvas, { keyColor: av?.keyColor ?? "#00B140", threshold: av?.chroma?.threshold ?? 0.16, feather: av?.chroma?.feather ?? 0.06, despill: av?.chroma?.despill ?? 0.35 });
    const fit = () => {
      const rect = this.root.querySelector(".dhs-stage")!.getBoundingClientRect();
      const w = Math.min(1280, Math.max(320, Math.round(rect.width * Math.min(2, devicePixelRatio || 1))));
      const h = Math.round(w * (rect.height / Math.max(1, rect.width)));
      this.renderer.resize(w, h);
    };
    fit();
    window.addEventListener("resize", fit);
    this.audio = new AudioQueue();
    this.audio.onChange = (playing) => {
      window.clearTimeout(this.talkingTimer);
      if (playing) {
        this.avatar.setSpeaking(true);
        this.speakingUntil = Date.now();
        this.setState("speaking");
      } else {
        this.talkingTimer = window.setTimeout(() => {
          this.avatar.setSpeaking(false);
          if (this.state === "speaking") this.setState("idle");
        }, 150);
      }
    };
    this.session = new SessionClient({
      baseUrl: this.baseUrl(),
      wsUrl: `${this.baseUrl().replace(/^http/, "ws")}${data.wsPath}`,
      sessionId: data.sessionId,
      onEvent: (ev) => this.handleEvent(ev),
      onBinary: (bytes) => void this.audio.enqueue(bytes, "audio/mpeg"),
      onError: (message) => this.emit("error", message)
    });
    await this.avatar.start();
    this.renderer.start(this.avatar.idle);
    this.emit("ready", data.agent);
  }

  private handleEvent(ev: Record<string, any>): void {
    switch (ev.type) {
      case "state":
        if (ev.value === "listening" || ev.value === "thinking" || ev.value === "idle") this.setState(ev.value);
        break;
      case "asr.final":
        this.emit("asr", ev.text);
        break;
      case "llm.delta":
        this.captions.textContent = (this.captions.textContent ?? "") + ev.text;
        this.emit("reply", ev.text);
        break;
      case "llm.done":
        this.emit("reply", { final: ev.text, citations: ev.citations });
        break;
      case "tts.end":
        break;
      case "error":
        this.captions.textContent = `⚠️ ${String(ev.message ?? "error")}`;
        this.emit("error", ev.message);
        break;
    }
  }

  private bindEvents(): void {
    const submit = () => {
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = "";
      this.captions.textContent = "";
      this.session?.send({ type: "text", text });
    };
    (this.root.querySelector(".dhs-send") as HTMLButtonElement).addEventListener("click", submit);
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submit();
    });
    this.micBtn.addEventListener("pointerdown", async (e) => {
      e.preventDefault();
      if (this.recording) return;
      try {
        if (this.audio?.isPlaying) this.doInterrupt();
        this.recording = await createMicRecorder(() => {});
        this.captions.textContent = "";
        this.session?.send({ type: "audio.start", mime: "audio/webm" });
        this.setState("listening");
        this.micBtn.textContent = this.labels.stopMic;
      } catch (error) {
        this.emit("error", (error as Error).message);
        this.setState("error");
      }
    });
    const finishRecording = async () => {
      if (!this.recording) return;
      const rec = this.recording;
      this.recording = null;
      this.micBtn.textContent = this.labels.startMic;
      try {
        const blob = await rec.stop();
        const buf = await blob.arrayBuffer();
        this.session.sendBinary(new Uint8Array(buf));
        this.session.send({ type: "audio.end", mime: blob.type });
      } catch {
        // ignore
      }
    };
    this.micBtn.addEventListener("pointerup", () => void finishRecording());
    this.micBtn.addEventListener("pointercancel", () => void finishRecording());
    this.interruptBtn.addEventListener("click", () => this.doInterrupt());
  }

  doInterrupt(): void {
    this.audio?.stopAll();
    this.avatar?.setSpeaking(false);
    this.session?.send({ type: "interrupt" });
    this.setState("idle");
  }

  ask(text: string): void {
    this.captions.textContent = "";
    this.session?.send({ type: "text", text });
  }

  destroy(): void {
    this.session?.close();
    this.audio?.stopAll();
    this.renderer?.stop();
    this.avatar?.destroy();
    this.root.remove();
  }
}
