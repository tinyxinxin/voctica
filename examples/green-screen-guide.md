# Avatar recording guide

Goal: two clips of the same person that the browser can switch between with an invisible cross-fade after chroma keying.

## Checklist

1. **Same camera & tripod position** for both clips. Do not zoom, move or change focus between them.
2. **Same resolution** — the server rejects `idle` and `talking` clips of different width/height.
3. **Green or blue backdrop**, evenly lit: at least two lights on the screen, subject 1 m in front to avoid spill and shadows.
4. **No green clothing / no blue clothing** when using a green / blue screen.
5. **Idle clip**: calm, looping pose (blink, slight sway, breathing). 10–30 s.
6. **Talking clip**: natural speaking loop, hands inside frame. 10–30 s. Keep the first frame close to the idle first frame.
7. **Export**: H.264 MP4, yuv420p, 25–30 fps, 1080p portrait (1080×1920) or portrait 720×1280; small file (<100 MB).
8. **Chroma settings**: default key colour `#00B140` (green) or `#0047BB` (blue); adjust threshold/feather/despill per avatar in the admin when edges are fringed or the background is not fully removed.

## Browser notes

- Microphone needs HTTPS (or localhost).
- The avatar canvas uses WebGL2. If unavailable the SDK falls back to Canvas2D keying at reduced quality.
- Safari may require a user gesture before audio/video can start; the built-in mic button is such a gesture.
