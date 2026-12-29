export interface AvatarAssets {
  idle: string | null;
  talking: string | null;
  coverUrl?: string | null;
}

/**
 * AvatarPlayer keeps two synchronized same-size videos (idle and talking) and
 * switches between them with a short cross-fade. The switch is driven by the
 * caller's "is TTS actually audibly playing" signal.
 */
export class AvatarPlayer {
  readonly idle: HTMLVideoElement;
  readonly talking: HTMLVideoElement;
  private container: HTMLElement;
  private fadeMs: number;
  private target = "idle";
  private current = "idle";

  constructor(container: HTMLElement, assets: AvatarAssets, opts: { fadeMs?: number } = {}) {
    this.container = container;
    this.fadeMs = opts.fadeMs ?? 200;
    this.idle = document.createElement("video");
    this.talking = document.createElement("video");
    for (const v of [this.idle, this.talking]) {
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.preload = "auto";
      v.style.position = "absolute";
      v.style.inset = "0";
      v.style.width = "100%";
      v.style.height = "100%";
      v.style.objectFit = "cover";
      v.style.transition = `opacity ${this.fadeMs}ms ease`;
      v.style.opacity = "0";
    }
    this.idle.style.opacity = "1";
    if (assets.idle) this.idle.src = assets.idle;
    if (assets.talking) this.talking.src = assets.talking;
    this.idle.poster = assets.coverUrl ?? "";
    container.appendChild(this.idle);
    container.appendChild(this.talking);
  }

  async start(): Promise<void> {
    // Both videos play continuously; only opacity changes. This avoids load stalls.
    try {
      await Promise.allSettled([this.idle.play(), this.talking.play()]);
    } catch {
      // autoplay may be blocked until a user gesture; caller retries on interaction
    }
  }

  setSpeaking(speaking: boolean): void {
    this.target = speaking ? "talking" : "idle";
    if (this.target === this.current) return;
    this.current = this.target;
    this.idle.style.opacity = this.target === "idle" ? "1" : "0";
    this.talking.style.opacity = this.target === "talking" ? "1" : "0";
  }

  pause(): void {
    this.idle.pause();
    this.talking.pause();
  }

  resume(): void {
    void this.idle.play();
    void this.talking.play();
  }

  destroy(): void {
    this.idle.pause();
    this.talking.pause();
    this.idle.remove();
    this.talking.remove();
  }
}
