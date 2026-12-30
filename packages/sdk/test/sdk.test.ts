import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const sdkSrc = readFileSync(resolve(root, "packages/sdk/src/index.ts"), "utf8");
const avatarSrc = readFileSync(resolve(root, "packages/sdk/src/avatar.ts"), "utf8");
const chromaSrc = readFileSync(resolve(root, "packages/sdk/src/chroma.ts"), "utf8");

describe("SDK chroma key wiring (regression: raw videos used to cover the canvas)", () => {
  it("raw videos are hidden so only the keyed canvas is visible", () => {
    expect(avatarSrc).toContain('v.style.opacity = "0"');
    expect(avatarSrc).toContain('v.style.zIndex = "-1"');
    // The old buggy code set opacity 1 on idle and toggled raw video opacity.
    expect(avatarSrc).not.toContain("this.idle.style.opacity = 1");
    expect(avatarSrc).not.toContain('this.idle.style.opacity = this.target === "idle" ? "1" : "0"');
  });

  it("renderer draws the active (idle/talking) video through a provider", () => {
    expect(avatarSrc).toContain("activeVideo()");
    expect(chromaSrc).toContain("this.videoProvider ? this.videoProvider() : this.video");
    expect(sdkSrc).toContain("this.renderer.start(() => this.avatar.activeVideo())");
  });

  it("reasoning deltas are rendered as text but never sent to TTS", () => {
    expect(sdkSrc).toContain('case "llm.reasoning"');
    expect(sdkSrc).toContain("this.reasoningEl.textContent");
    // audio queue only receives binary frames from the server (TTS output)
    expect(sdkSrc).toContain("onBinary: (bytes) => void this.audio.enqueue(bytes, \"audio/mpeg\")");
  });

  it("page mode supports input modes and showText=false", () => {
    expect(sdkSrc).toContain('inputMode === "voice"');
    expect(sdkSrc).toContain('inputMode === "text"');
    expect(sdkSrc).toContain("data.agent.showText === false");
    expect(sdkSrc).toContain("data.agent.pageTitle");
    expect(sdkSrc).toContain("data.agent.pageLogo");
  });
});
