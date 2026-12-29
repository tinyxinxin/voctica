/**
 * ChromaKeyVideo — draws a <video> to a canvas with realtime chroma keying.
 * Uses WebGL2 when available (YCbCr chroma distance + feather + despill); falls
 * back to a very simple Canvas2D keying path at a reduced frame rate.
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
in vec2 vUv;
out vec4 outColor;

vec3 rgb2ycc(vec3 c) {
  // BT.709-ish luma and chroma difference (Cb/Cr)
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return vec3(y, c.b - y, c.r - y);
}

void main() {
  vec4 tex = texture(uTex, vUv);
  vec3 c = tex.rgb;
  vec3 ycc = rgb2ycc(c);
  vec3 key = rgb2ycc(uKeyColor);
  float d = distance(ycc.yz, key.yz);
  float alpha = smoothstep(uThreshold, uThreshold + uFeather, d);
  // despill: pull the key hue back toward neutral using luma
  vec3 neutral = vec3(ycc.x);
  vec3 despilled = mix(c, neutral, clamp(uDespill, 0.0, 1.0));
  outColor = vec4(despilled, alpha);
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
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  start(video: HTMLVideoElement): void {
    this.video = video;
    this.running = true;
    const tick = () => {
      if (!this.running || !this.video) return;
      this.draw(this.video);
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
      gl.uniform3f(gl.getUniformLocation(this.program, "uKeyColor"), key[0], key[1], key[2]);
      gl.uniform1f(gl.getUniformLocation(this.program, "uThreshold"), this.options.threshold);
      gl.uniform1f(gl.getUniformLocation(this.program, "uFeather"), this.options.feather);
      gl.uniform1f(gl.getUniformLocation(this.program, "uDespill"), this.options.despill);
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
