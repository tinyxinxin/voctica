import { ChromaKeyRenderer } from "./chroma.js";
import { AvatarPlayer } from "./avatar.js";
import { SessionClient, AudioQueue, type AgentPublicConfig, type VocticaOptions, type SdkEvent, type SdkState, type SessionResponse } from "./session.js";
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
  thinkingLabel: string;
  tapToStart: string;
  thinkingMode: string;
}

const LABELS: Record<string, UILabels> = {
  zh: { placeholder: "输入问题，或按住麦克风说话", listening: "正在听…", thinking: "思考中…", speaking: "说话中…", startMic: "按住说话", stopMic: "松开结束", send: "发送", interrupt: "打断", error: "出错了，请重试", thinkingLabel: "思考过程", tapToStart: "点击开始对话", thinkingMode: "思考中" },
  en: { placeholder: "Type a question or hold the mic", listening: "Listening…", thinking: "Thinking…", speaking: "Speaking…", startMic: "Hold to talk", stopMic: "Release to send", send: "Send", interrupt: "Interrupt", error: "Something went wrong", thinkingLabel: "Reasoning", tapToStart: "Tap to start", thinkingMode: "Thinking" }
};

export class Voctica {
  private opts: VocticaOptions;
  private root: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private captions!: HTMLElement;
  private reasoningEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private input!: HTMLInputElement;
  private micBtn!: HTMLButtonElement;
  private sendBtn!: HTMLButtonElement;
  private interruptBtn!: HTMLButtonElement;
  private bar!: HTMLElement;
  private titleEl!: HTMLElement;
  private logoEl!: HTMLImageElement;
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
  private isPage: boolean;
  private started = false;

  constructor(opts: VocticaOptions) {
    this.opts = opts;
    this.isPage = opts.mode === "page";
    this.labels = LABELS[opts.lang ?? "zh"] ?? LABELS.zh;
    const mount = typeof opts.mount === "string" ? (document.querySelector(opts.mount) as HTMLElement | null) : opts.mount;
    this.root = document.createElement("div");
    this.root.className = `voc-root ${this.isPage ? "voc-page" : "voc-bubble"}`;
    this.root.dataset.position = opts.position ?? "bottom-right";
    this.root.innerHTML = `
      <style>
        .voc-root{position:fixed;right:20px;bottom:20px;width:360px;max-width:calc(100vw - 24px);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Segoe UI",Helvetica,Arial,sans-serif;z-index:2147483000}
        .voc-root[data-position="bottom-left"]{left:20px;right:auto}
        .voc-root[data-position="inline"]{position:relative;right:auto;bottom:auto;left:auto;z-index:auto;width:100%}
        .voc-card{background:var(--voc-surface,#1a1a1a);color:var(--voc-text,#f4f6f8);border-radius:12px;overflow:hidden;box-shadow:0 8px 28px rgba(0,0,0,.28)}
        .voc-stage{position:relative;width:100%;aspect-ratio:9/16;max-height:70vh;background:radial-gradient(circle at 50% 30%,rgba(255,255,255,.07),transparent 70%)}
        .voc-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:contain}
        .voc-text{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;pointer-events:none;z-index:2}
        .voc-text > *{flex:0 1 auto;min-height:0}
        .voc-caption{position:relative;left:auto;right:auto;bottom:auto;margin:0 12px 12px;padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.58);font-size:14px;line-height:1.5;max-height:32%;overflow:auto;white-space:pre-wrap;pointer-events:auto}
        .voc-caption:empty{display:none}
        .voc-reasoning{position:relative;left:auto;right:auto;top:auto;margin:12px 12px 0;padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.42);font-size:12px;line-height:1.5;max-height:24%;overflow:auto;white-space:pre-wrap;opacity:.85;pointer-events:auto}
        .voc-reasoning:empty{display:none}
        .voc-status{position:absolute;left:50%;top:12px;transform:translateX(-50%);padding:3px 10px;border-radius:999px;background:rgba(0,0,0,.55);font-size:12px;z-index:3}
        .voc-status:empty{display:none}
        .voc-start{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;border:0;cursor:pointer;background:rgba(0,0,0,.25);color:#fff;font-size:16px;z-index:5}
        .voc-bar{display:flex;gap:8px;padding:10px;align-items:center;background:var(--voc-surface,#1a1a1a)}
        .voc-bar input{flex:1;min-width:0;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:inherit;font-size:14px;outline:none}
        .voc-bar input:focus{border-color:var(--voc-primary,#00c29a);box-shadow:0 0 0 2px rgba(0,194,154,.18)}
        .voc-bar button{padding:9px 12px;border-radius:8px;border:0;cursor:pointer;font-size:14px;background:var(--voc-primary,#00c29a);color:#fff}
        .voc-bar button:hover{filter:brightness(1.06)}
        .voc-bar button.voc-secondary{background:rgba(255,255,255,.14)}
        .voc-bar button:disabled{opacity:.45;cursor:not-allowed}
        /* page mode: full-viewport standalone page */
        .voc-root.voc-page{position:relative;inset:auto;width:100%;max-width:none;min-height:100vh;display:flex;flex-direction:column;background:var(--voc-page-bg,#f5f6f7)}
        .voc-root.voc-page .voc-page-head{display:flex;align-items:center;justify-content:center;gap:10px;padding:14px 16px;flex-shrink:0}
        .voc-root.voc-page .voc-page-head img{width:32px;height:32px;object-fit:contain;border-radius:8px}
        .voc-root.voc-page .voc-page-head .voc-page-title{font-size:16px;font-weight:600;color:#1f2329}
        .voc-root.voc-page .voc-card{flex:1;min-height:0;border-radius:0;box-shadow:none;background:transparent;display:flex;flex-direction:column}
        .voc-root.voc-page .voc-stage{flex:1;min-height:0;max-height:none;aspect-ratio:auto;background:transparent;display:flex;align-items:center;justify-content:center}
        .voc-root.voc-page .voc-stage canvas{position:relative;inset:auto;width:100%;height:100%;max-height:100%;object-fit:contain}
        .voc-root.voc-page .voc-text{position:absolute;inset:0;justify-content:flex-end;align-items:center;padding:0 8px}
        .voc-root.voc-page .voc-text > *{width:min(680px,calc(100% - 24px));max-width:100%}
        .voc-root.voc-page .voc-caption{position:relative;margin:0 auto 10px;width:min(680px,calc(100% - 24px));background:#fff;color:#1f2329;box-shadow:0 2px 10px rgba(0,0,0,.08);border-radius:12px}
        .voc-root.voc-page .voc-reasoning{position:relative;margin:10px auto 0;width:min(680px,calc(100% - 24px));background:#f0f4f3;color:#4b5563}
        .voc-root.voc-page .voc-status{position:absolute;top:10px;background:#e6f6f2;color:#0a8f78}
        .voc-root.voc-page .voc-bar{background:transparent;padding:10px 16px 18px;justify-content:center}
        .voc-root.voc-page .voc-bar input{background:#fff;color:#1f2329;border-color:#d9dcdf;max-width:560px}
        .voc-root.voc-page .voc-bar button{padding:10px 16px}
        /* layout variants for text placement and avatar placement */
        .voc-root.voc-page[data-text-pos="top"] .voc-text{justify-content:flex-start}
        .voc-root.voc-page[data-text-pos="top"] .voc-reasoning{margin-top:0}
        .voc-root.voc-page[data-text-pos="top"] .voc-text{padding-top:10px}
        .voc-root.voc-page[data-text-pos="left"] .voc-text{justify-content:center;align-items:flex-start}
        .voc-root.voc-page[data-text-pos="left"] .voc-caption,
        .voc-root.voc-page[data-text-pos="left"] .voc-reasoning{width:min(46%,420px);margin-left:4px}
        .voc-root.voc-page[data-text-pos="right"] .voc-text{justify-content:center;align-items:flex-end}
        .voc-root.voc-page[data-text-pos="right"] .voc-caption,
        .voc-root.voc-page[data-text-pos="right"] .voc-reasoning{width:min(46%,420px);margin-right:4px}
        .voc-root.voc-page[data-avatar-pos="top"] .voc-stage{align-items:flex-start}
        .voc-root.voc-page[data-avatar-pos="bottom"] .voc-stage{align-items:flex-end}
        .voc-root.voc-page .voc-start{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;border:0;cursor:pointer;background:rgba(0,0,0,.25);color:#fff;font-size:16px;z-index:5}
        .voc-root.voc-page .voc-start.hidden{display:none}
        .voc-root.voc-bubble .voc-start{display:none}
        .voc-hidden{display:none!important}
      </style>
      <div class="voc-page-head voc-hidden">
        <img class="voc-page-logo" alt="" />
        <span class="voc-page-title"></span>
      </div>
      <div class="voc-card">
        <div class="voc-stage">
          <canvas></canvas>
          <button class="voc-start" type="button">${this.labels.tapToStart}</button>
          <div class="voc-status"></div>
          <div class="voc-text">
            <div class="voc-reasoning"></div>
            <div class="voc-caption"></div>
          </div>
        </div>
        <div class="voc-bar">
          <button class="voc-mic" type="button">${this.labels.startMic}</button>
          <button class="voc-interrupt voc-secondary" type="button" style="display:none">${this.labels.interrupt}</button>
          <input type="text" placeholder="${this.labels.placeholder}" />
          <button class="voc-send" type="button">${this.labels.send}</button>
        </div>
      </div>`;
    (mount ?? document.body).appendChild(this.root);
    this.canvas = this.root.querySelector("canvas") as HTMLCanvasElement;
    this.captions = this.root.querySelector(".voc-caption") as HTMLElement;
    this.reasoningEl = this.root.querySelector(".voc-reasoning") as HTMLElement;
    this.statusEl = this.root.querySelector(".voc-status") as HTMLElement;
    this.input = this.root.querySelector("input") as HTMLInputElement;
    this.micBtn = this.root.querySelector(".voc-mic") as HTMLButtonElement;
    this.sendBtn = this.root.querySelector(".voc-send") as HTMLButtonElement;
    this.interruptBtn = this.root.querySelector(".voc-interrupt") as HTMLButtonElement;
    this.bar = this.root.querySelector(".voc-bar") as HTMLElement;
    this.titleEl = this.root.querySelector(".voc-page-title") as HTMLElement;
    this.logoEl = this.root.querySelector(".voc-page-logo") as HTMLImageElement;
    if (opts.theme) {
      this.root.style.setProperty("--voc-primary", opts.theme.primary ?? "#00c29a");
      this.root.style.setProperty("--voc-surface", opts.theme.surface ?? "#1a1a1a");
      this.root.style.setProperty("--voc-text", opts.theme.text ?? "#f4f6f8");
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

  private async fetchSession(): Promise<SessionResponse> {
    if (this.opts.agentId) {
      const res = await fetch(`${this.baseUrl()}/api/v1/page/${this.opts.agentId}/session`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      if (!res.ok) throw new Error(`session_error_${res.status}`);
      return (await res.json()) as SessionResponse;
    }
    const res = await fetch(`${this.baseUrl()}/api/v1/session`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: this.opts.agentKey, origin: location.origin }) });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as any).error ?? `session_error_${res.status}`);
    }
    return (await res.json()) as SessionResponse;
  }

  async start(): Promise<void> {
    const data = await this.fetchSession();
    this.agent = data.agent;
    const av = data.agent.avatar;

    // ---- apply per-agent presentation options ----
    if (this.isPage) {
      document.title = data.agent.pageTitle || data.agent.name;
      if (data.agent.pageLogo) {
        this.logoEl.src = data.agent.pageLogo;
        this.logoEl.classList.remove("voc-hidden");
      }
      this.titleEl.textContent = data.agent.pageTitle || data.agent.name;
      this.root.querySelector(".voc-page-head")!.classList.remove("voc-hidden");
      this.root.dataset.textPos = data.agent.textPosition ?? "bottom";
      this.root.dataset.avatarPos = data.agent.avatarPosition ?? "center";
      if (data.agent.showText === false) {
        this.captions.classList.add("voc-hidden");
        this.reasoningEl.classList.add("voc-hidden");
      }
      const inputMode = data.agent.inputMode ?? "both";
      if (inputMode === "voice") this.input.style.display = "none";
      if (inputMode === "text") this.micBtn.style.display = "none";
    }

    this.avatar = new AvatarPlayer(this.root.querySelector(".voc-stage") as HTMLElement, { idle: av?.idle ?? null, talking: av?.talking ?? null, coverUrl: av?.coverUrl ?? null });
    this.renderer = new ChromaKeyRenderer(this.canvas, { keyColor: av?.keyColor ?? "#00B140", threshold: av?.chroma?.threshold ?? 0.5, feather: av?.chroma?.feather ?? 0.1, despill: av?.chroma?.despill ?? 0.85 });
    const fit = () => {
      const stage = this.root.querySelector(".voc-stage") as HTMLElement;
      const rect = stage.getBoundingClientRect();
      // Match the source video's aspect ratio so the standing figure is not cropped.
      const src = this.avatar.activeVideo();
      const ratio = src && src.videoWidth && src.videoHeight ? src.videoWidth / src.videoHeight : 9 / 16;
      const w = Math.max(200, Math.round(rect.width * Math.min(2, devicePixelRatio || 1)));
      const h = Math.round(w / ratio);
      // Render at least at the source video's native resolution (capped) so
      // the chroma key cuts edges on real pixels instead of upscaled ones.
      const minW = Math.min(1440, src && src.videoWidth ? src.videoWidth : 0);
      const cw = Math.max(w, Math.min(minW, 1440));
      const ch = Math.round(cw / ratio);
      this.renderer.resize(cw, ch);
    };
    fit();
    window.addEventListener("resize", fit);

    this.audio = new AudioQueue();
    this.audio.onChange = (playing) => {
      window.clearTimeout(this.talkingTimer);
      if (playing) {
        this.avatar.setSpeaking(true);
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

    // Render the chroma-keyed canvas from whichever video is currently active
    // (idle vs talking) — the raw videos themselves stay hidden.
    this.renderer.start(() => this.avatar.activeVideo());
    await this.avatar.start();
    fit();
    this.emit("ready", data.agent);

    if (this.isPage) {
      // Autoplay policy: show a start overlay until the first user gesture.
      const startBtn = this.root.querySelector(".voc-start") as HTMLButtonElement;
      startBtn.addEventListener("click", () => {
        startBtn.classList.add("hidden");
        void this.avatar.start();
        void this.audio.ensureRunning();
      }, { once: true });
    } else {
      await this.avatar.start();
    }
  }

  private handleEvent(ev: Record<string, any>): void {
    switch (ev.type) {
      case "state":
        if (ev.value === "listening" || ev.value === "thinking" || ev.value === "idle") this.setState(ev.value);
        break;
      case "asr.final":
        this.emit("asr", ev.text);
        break;
      case "llm.reasoning":
        if (this.agent.showText !== false) this.reasoningEl.textContent = (this.reasoningEl.textContent ?? "") + ev.text;
        this.emit("reasoning", ev.text);
        break;
      case "llm.delta":
        this.captions.textContent = (this.captions.textContent ?? "") + ev.text;
        if (this.state === "thinking") this.setState("speaking");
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
      this.reasoningEl.textContent = "";
      this.session?.send({ type: "text", text });
    };
    this.sendBtn.addEventListener("click", submit);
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
        this.reasoningEl.textContent = "";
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
    this.reasoningEl.textContent = "";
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
