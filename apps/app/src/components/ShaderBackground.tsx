import { useEffect, useRef } from 'react'

// Animated mesh-gradient background, drawn by a single fullscreen fragment
// shader. Deliberately hand-rolled instead of pulling shadergradient: that
// library drags in three + @react-three/fiber + drei (~600 kB gzip) to render
// what is, in the end, one quad. This file is ~4 kB and has no dependencies.
//
// Not used on /overlay: an OBS browser source shares the machine with a live
// encoder, and index.css keeps that page fully transparent anyway.

interface Props {
  /**
   * 0–1. How far the mesh pushes over the flat background colour. The default
   * is intentionally low — this is ambience behind a working UI, and anything
   * brighter washes the panels out.
   */
  intensity?: number
}

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2  u_res;
uniform float u_time;
uniform vec3  u_bg;
uniform vec3  u_c1;
uniform vec3  u_c2;
uniform vec3  u_c3;
uniform vec3  u_c4;
uniform float u_intensity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + 17.3;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / max(u_res.x, u_res.y);
  float t = u_time * 0.06;

  // Two rounds of domain warping. This is what turns plain blobs into the
  // folded, liquid-looking bands.
  vec2 q = vec2(fbm(uv * 1.6 + t), fbm(uv * 1.6 + vec2(4.7, 2.3) - t));
  vec2 r = vec2(
    fbm(uv * 1.6 + 2.4 * q + vec2(1.7, 9.2) + 0.9 * t),
    fbm(uv * 1.6 + 2.4 * q + vec2(8.3, 2.8) - 0.7 * t)
  );
  float f = fbm(uv * 1.6 + 2.6 * r);

  vec3 col = mix(u_c2, u_c1, clamp(f * f * 2.2, 0.0, 1.0));
  col = mix(col, u_c3, clamp(length(q) * 0.85, 0.0, 1.0));
  col = mix(col, u_c4, clamp(r.x * r.x * 1.1, 0.0, 1.0));

  // Fade into the flat page colour toward the edges so the canvas has no
  // visible seam with the rest of the layout — and so the middle of the screen,
  // where the panels live, stays dark enough to read against.
  float vign = 1.0 - smoothstep(0.12, 0.78, length(uv * vec2(1.0, 1.25)));
  col = mix(u_bg, col, clamp(vign * u_intensity, 0.0, 1.0));

  // Dither: gradients this dark band hard on 8-bit panels.
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;

  gl_FragColor = vec4(col, 1.0);
}
`

/** `#rgb` / `#rrggbb` → normalised rgb triplet. Falls back to black. */
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.trim().replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  if (full.length !== 6) return [0, 0, 0]
  const n = Number.parseInt(full, 16)
  if (!Number.isFinite(n)) return [0, 0, 0]
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh)
    return null
  }
  return sh
}

export default function ShaderBackground({ intensity = 0.55 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl =
      (canvas.getContext('webgl', { antialias: false, alpha: false, depth: false }) as
        | WebGLRenderingContext
        | null) ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null)
    // No WebGL (old browser, blocklisted GPU, software rendering disabled):
    // bail out silently — index.css already paints a CSS aurora underneath.
    if (!gl) return

    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    const prog = vs && fs ? gl.createProgram() : null
    if (!vs || !fs || !prog) return
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog)
      return
    }
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'a_pos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const u = {
      res: gl.getUniformLocation(prog, 'u_res'),
      time: gl.getUniformLocation(prog, 'u_time'),
      bg: gl.getUniformLocation(prog, 'u_bg'),
      c1: gl.getUniformLocation(prog, 'u_c1'),
      c2: gl.getUniformLocation(prog, 'u_c2'),
      c3: gl.getUniformLocation(prog, 'u_c3'),
      c4: gl.getUniformLocation(prog, 'u_c4'),
      intensity: gl.getUniformLocation(prog, 'u_intensity'),
    }

    // Palette comes from the CSS tokens, so no colour is duplicated in JS.
    // Read live rather than from a prop: pages call applyTheme() in their own
    // effect, which React runs *after* this child's — and a MutationObserver on
    // data-theme then keeps us in sync with theme switches for free.
    const uploadPalette = () => {
      const css = getComputedStyle(document.body)
      const token = (name: string) => hexToRgb(css.getPropertyValue(name))
      gl.uniform3fv(u.bg, token('--bg'))
      gl.uniform3fv(u.c1, token('--aurora-1'))
      gl.uniform3fv(u.c2, token('--aurora-2'))
      gl.uniform3fv(u.c3, token('--aurora-3'))
      gl.uniform3fv(u.c4, token('--aurora-4'))
      gl.uniform1f(u.intensity, intensity)
    }
    uploadPalette()

    // Mesh gradients are very low frequency: rendering at half resolution and
    // letting the browser upscale is indistinguishable and ~4x cheaper.
    const SCALE = 0.5
    let w = 0
    let h = 0
    const resize = () => {
      const nw = Math.max(1, Math.round(window.innerWidth * SCALE))
      const nh = Math.max(1, Math.round(window.innerHeight * SCALE))
      if (nw === w && nh === h) return
      w = nw
      h = nh
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
      gl.uniform2f(u.res, w, h)
    }
    resize()

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const draw = (tSec: number) => {
      gl.uniform1f(u.time, tSec)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      canvas.style.opacity = '1'
    }

    let raf = 0
    let last = 0
    const start = performance.now()

    // ~30 fps is plenty for something drifting this slowly, and it halves the
    // GPU cost on a machine that is also encoding a stream.
    const FRAME_MS = 33

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < FRAME_MS) return
      last = now
      resize()
      draw((now - start) / 1000)
    }

    if (reduced) {
      // Respect the preference: one static frame, no loop at all.
      draw(0)
    } else {
      raf = requestAnimationFrame(loop)
    }

    // Don't burn cycles while the tab is hidden (streamers keep this on a
    // second monitor, often behind OBS).
    const onVisibility = () => {
      if (reduced) return
      if (document.hidden) {
        cancelAnimationFrame(raf)
        raf = 0
      } else if (!raf) {
        last = 0
        raf = requestAnimationFrame(loop)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    // Theme switch (or the page applying its stored theme just after mount):
    // re-read the tokens. In reduced-motion mode nothing redraws on its own, so
    // repaint the single static frame here too.
    const themeObserver = new MutationObserver(() => {
      uploadPalette()
      if (reduced) draw(0)
    })
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] })

    // A lost context leaves a transparent canvas; the CSS aurora shows through.
    const onLost = (e: Event) => {
      e.preventDefault()
      cancelAnimationFrame(raf)
      raf = 0
    }
    canvas.addEventListener('webglcontextlost', onLost)
    window.addEventListener('resize', resize)

    return () => {
      cancelAnimationFrame(raf)
      themeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onLost)
      window.removeEventListener('resize', resize)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [intensity])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      // Starts transparent and fades in on the first painted frame, so a slow
      // GL init never flashes a black rectangle over the page.
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        width: '100%',
        height: '100%',
        display: 'block',
        pointerEvents: 'none',
        opacity: 0,
        transition: 'opacity 700ms ease',
      }}
    />
  )
}
