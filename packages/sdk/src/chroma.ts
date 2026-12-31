/**
 * ChromaKeyRenderer — draws a <video> to a canvas with real-time chroma keying.
 *
 * The matte is resolution-adaptive: instead of per-pixel chroma thresholds that
 * break up into stair-steps along the silhouette, the shader
 *  1. measures each pixel's "keyness" as its chroma (colour minus its own grey)
 *     projected on the screen colour's chroma direction — so green AND blue
 *     screens work uniformly from `keyColor`, and neutral/skin/clothing colours
 *     score near zero;
 *  2. turns that into a *soft* matte centred on `threshold`; the spatial
 *     antialiasing comes from a 3×3 tent blur, while the un-blurred matte pins
 *     screen pixels to fully transparent so no haze leaks along the edge;
 *  3. erodes the subject by ~1 px so leftover screen-coloured pixels at the
 *     silhouette are removed rather than left as a fringe;
 *  4. replaces edge colours with the nearest fully-opaque subject colour (edge
 *     colour extension) and applies a final despill, then outputs premultiplied
 *     RGBA for correct compositing.
 * Only 9 texture fetches per pixel are used, which keeps 1080p real-time even
 * on integrated GPUs.
 *
 * WebGL2 is used when available; a simple Canvas2D fallback keys by colour
 * distance for environments without WebGL2.
 */
export interface ChromaOptions {
  keyColor: string | [number, number, number];
  threshold: number;
  feather: number;
  despill: number;
}

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5); gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec3 uKeyColor;
uniform float uThreshold;
uniform float uFeather;
uniform float uDespill;
uniform vec2 uTexel;   // 1 / source video resolution
uniform float uPixel;  // one destination pixel, in source-texel units
in vec2 vUv;
out vec4 outColor;

// Chroma vector of a colour: colour minus its own grey (luma-independent hue
// direction). Neutral colours, whites, skin and dark clothing all have small
// chroma magnitude, so they cannot be mistaken for the screen.
vec3 chromaOf(vec3 c) {
  return c - vec3((c.r + c.g + c.b) / 3.0);
}

// "Keyness": 1.0 for the pure screen colour, 0.0 for neutral colours, negative
// for colours on the opposite side of the colour wheel.
float keyness(vec3 c) {
  vec3 K = chromaOf(uKeyColor);
  float k2 = max(dot(K, K), 1e-4);
  return dot(chromaOf(c), K) / k2;
}

vec3 sampleAt(vec2 uv) {
  return texture(uTex, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
}

// Raw matte for an already-sampled colour: 1 = screen, 0 = subject.
float matteOf(vec3 c) {
  // The matte is centred on the threshold. Its soft band stays narrow in
  // keyness units (the spatial antialiasing is done by the tent blur below),
  // otherwise neutral colours far from the screen would turn semi-transparent.
  float halfBand = max(uFeather * 0.5, min(uPixel, 2.0) * 0.03);
  return smoothstep(uThreshold - halfBand, uThreshold + halfBand, keyness(c));
}

float matteAt(vec2 uv) {
  return matteOf(sampleAt(uv));
}

vec3 despill(vec3 c, float strength) {
  // Clamp the screen's dominant channel to the strongest of the other two.
  // For a green screen this is the classic g = min(g, max(r, b)) spill
  // suppression; navy/blue clothing (where blue dominates green) is untouched.
  if (uKeyColor.g >= uKeyColor.r && uKeyColor.g >= uKeyColor.b) {
    c.g = c.g - max(0.0, c.g - max(c.r, c.b)) * strength;
  } else if (uKeyColor.b >= uKeyColor.r && uKeyColor.b >= uKeyColor.g) {
    c.b = c.b - max(0.0, c.b - max(c.r, c.g)) * strength;
  } else {
    c.r = c.r - max(0.0, c.r - max(c.g, c.b)) * strength;
  }
  return c;
}

// Screen-tinted pixels only: true where the pixel is close to the key colour's
// hue (within a generous margin). This keeps despill from touching the subject
// when the configured key colour does not match the actual backdrop.
float nearScreen(vec3 c) {
  vec3 K = chromaOf(uKeyColor);
  float k2 = max(dot(K, K), 1e-4);
  return smoothstep(0.08, 0.25, dot(chromaOf(c), K) / k2);
}

void main() {
  vec3 c = sampleAt(vUv);

  // 3×3 tent-weighted pass over the neighbourhood: blur of the matte (averages
  // away per-pixel stair-steps), erosion of the subject edge, and the closest
  // confident foreground colour (edge colour extension, see below). 9 texture
  // fetches per pixel keeps 1080p real-time even on integrated GPUs.
  vec3 fg = c;
  float best = 0.0;
  float sum = 0.0, wsum = 0.0;
  float m = matteOf(c);
  float erode = 1.0 - m;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
      vec3 s = sampleAt(uv);
      float m = matteOf(s);
      float w = (2.0 - abs(float(x))) * (2.0 - abs(float(y)));
      sum += m * w;
      wsum += w;
      erode = min(erode, 1.0 - m);
      // Prefer confident foreground pixels that are spatially close. The gate
      // is generous enough that a silhouette pixel always finds a subject
      // neighbour; if none exists (isolated green speck) fg stays screen-coloured
      // and is handled by the fallback below.
      float score = smoothstep(0.25, 0.7, 1.0 - m) / (1.0 + float(x * x + y * y) * 0.35);
      if (score > best) { best = score; fg = s; }
    }
  }
  float blurred = sum / wsum;

  // matteOf() returns 1 for the screen and 0 for the subject; alpha is the
  // inverse (1 = subject visible).
  float subj = 1.0 - m;          // un-blurred subject confidence at this pixel
  float soft = smoothstep(0.55, 0.92, 1.0 - blurred);
  // A screen-coloured pixel is forced transparent (subj ≈ 0) — the blur must
  // not leak opacity onto the screen, otherwise a green haze appears around
  // the silhouette. Subject pixels use the soft ramp; erosion trims the rim.
  float alpha = soft * subj;
  alpha = clamp(alpha * (0.65 + 0.35 * erode), 0.0, 1.0);
  alpha = smoothstep(0.02, 0.35, alpha);
  alpha *= texture(uTex, vUv).a;

  // Edge colour extension (spatial matting): pixels on the silhouette are a
  // blend of subject and screen colour, so even after despill their RGB is
  // contaminated. Replacing their colour with the nearest fully-opaque
  // neighbour ("pull the foreground colour outward") removes the coloured halo
  // while keeping the soft alpha ramp.
  vec3 d = clamp(fg, 0.0, 1.0);
  // No subject neighbour (isolated speck inside the green area): stay
  // transparent instead of showing a key-coloured dot.
  alpha *= smoothstep(0.05, 0.3, best);

  // A final light despill on the foreground colour, so no green/blue cast
  // survives even where the extension picked a slightly tinted neighbour.
  float strength = clamp(uDespill + (1.0 - smoothstep(0.0, 0.7, alpha)) * 0.35, 0.0, 1.0);
  float tint = nearScreen(d);
  d = clamp(mix(d, despill(d, strength), tint), 0.0, 1.0);

  // Premultiplied output: matches gl.blendFunc(ONE, ONE_MINUS_SRC_ALPHA).
  outColor = vec4(d * alpha, alpha);
}`;

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0.69, 0.25];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class ChromaKeyRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private options: ChromaOptions;
  private raf = 0;
  private video: HTMLVideoElement | null = null;
  private videoProvider: (() => HTMLVideoElement | null) | null = null;
  private running = false;
  private onFrame?: () => void;

  constructor(canvas: HTMLCanvasElement, options: ChromaOptions) {
    this.canvas = canvas;
    this.options = { ...options };
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (gl) {
      this.gl = gl;
      this.initGl();
    } else {
      this.ctx2d = canvas.getContext("2d");
    }
  }

  setOptions(opts: Partial<ChromaOptions>): void {
    this.options = { ...this.options, ...opts };
  }

  get usingWebGL(): boolean {
    return Boolean(this.gl);
  }

  private initGl(): void {
    const gl = this.gl!;
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader error");
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error");
    this.program = prog;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.useProgram(prog);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  /**
   * Starts the render loop. `source` is either a fixed video element or a
   * provider function evaluated every frame (so the caller can swap between
   * the idle and talking videos without restarting the renderer).
   */
  start(source: HTMLVideoElement | (() => HTMLVideoElement | null)): void {
    if (typeof source === "function") {
      this.videoProvider = source;
    } else {
      this.video = source;
      this.videoProvider = null;
    }
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      const v = this.videoProvider ? this.videoProvider() : this.video;
      if (v) this.draw(v);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
    if (this.gl) this.gl.viewport(0, 0, width, height);
  }

  private draw(video: HTMLVideoElement): void {
    if (video.readyState < 2) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (this.gl && this.program && this.texture) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      } catch {
        return;
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.program);
      const key = Array.isArray(this.options.keyColor) ? this.options.keyColor : hexToRgb(this.options.keyColor);
      const vw = Math.max(1, video.videoWidth);
      const vh = Math.max(1, video.videoHeight);
      gl.uniform3f(gl.getUniformLocation(this.program, "uKeyColor"), key[0], key[1], key[2]);
      gl.uniform1f(gl.getUniformLocation(this.program, "uThreshold"), this.options.threshold);
      gl.uniform1f(gl.getUniformLocation(this.program, "uFeather"), this.options.feather);
      gl.uniform1f(gl.getUniformLocation(this.program, "uDespill"), this.options.despill);
      gl.uniform2f(gl.getUniformLocation(this.program, "uTexel"), 1 / vw, 1 / vh);
      // One destination pixel expressed in source texels.
      gl.uniform1f(gl.getUniformLocation(this.program, "uPixel"), vw / w);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.onFrame?.();
    } else if (this.ctx2d) {
      // Fallback: draw the frame; a simple alpha mask is applied by clearing keyed pixels.
      this.ctx2d.clearRect(0, 0, w, h);
      this.ctx2d.drawImage(video, 0, 0, w, h);
      try {
        const img = this.ctx2d.getImageData(0, 0, w, h);
        const key = Array.isArray(this.options.keyColor) ? this.options.keyColor : hexToRgb(this.options.keyColor);
        const data = img.data;
        const t = this.options.threshold * 150;
        for (let i = 0; i < data.length; i += 4) {
          const dr = data[i] - key[0] * 255;
          const dg = data[i + 1] - key[1] * 255;
          const db = data[i + 2] - key[2] * 255;
          if (Math.sqrt(dr * dr + dg * dg + db * db) < t) data[i + 3] = 0;
        }
        this.ctx2d.putImageData(img, 0, 0);
      } catch {
        // cross-origin video frames cannot be read; leave the frame as-is
      }
    }
  }
}
