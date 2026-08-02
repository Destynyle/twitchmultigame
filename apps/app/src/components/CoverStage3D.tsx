import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import {
  ACESFilmicToneMapping,
  Group,
  NearestFilter,
  PMREMGenerator,
  SRGBColorSpace,
  ShaderMaterial,
  TextureLoader,
  type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// The overlay's cover art as a floating 3D sleeve: slow auto-spin, gentle bob,
// drag to turn it by hand.
//
// Two deliberate looks:
//   studio — a clean product shot. Bevelled edges, a procedural studio
//            environment for real reflections, filmic tone mapping.
//   ps2    — the PlayStation-era look, on purpose: low internal resolution,
//            snapped vertices, affine texture warping, no filtering.
//
// Lazy-loaded from CoverStage — three + fiber are ~236 kB gzip, and only the
// overlay pays, only when a 3D mode is chosen. No drei: the CSP forbids CDN
// fetches, and both helpers used here ship inside three itself.
//
// NOTE on the drag: an OBS browser source receives no pointer events unless you
// right-click the source → Interact. The auto-spin is the baseline — what
// viewers actually see — and dragging is a bonus wherever a mouse exists.

export type CoverVariant = 'studio' | 'ps2'

/** Radians per second of idle rotation. */
const AUTO_SPEED = 0.45
/** Rendered frames per second, blurred vs revealed — see FramePump. */
const FPS_BLURRED = 8
const FPS_SHARP = 30
const FPS_DRAG = 60
/** Extra spread while masked, so the blur has more to smear. */
const BLURRED_SCALE = 1.45

interface Spin {
  angle: number
  velocity: number
  dragging: boolean
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/**
 * Drives the render loop on demand instead of every animation frame. While the
 * cover is blurred nothing is legible anyway, so we drop to a trickle — which
 * matters because the CSS blur is re-applied on every composited frame, and
 * this page shares a machine with a live encoder.
 */
function FramePump({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const id = setInterval(invalidate, 1000 / fps)
    return () => clearInterval(id)
  }, [fps, invalidate])
  return null
}

/**
 * A procedurally generated studio interior, prefiltered into an environment
 * map. It ships inside three, so this costs no network request and stays within
 * the CSP — the usual approach of loading an HDRI from a CDN would be blocked.
 */
function StudioEnvironment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = env.texture
    return () => {
      scene.environment = null
      env.texture.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
  return null
}

// ─── PS2-era material ────────────────────────────────────────────────────────
// Two effects carry the whole look. Vertex snapping: the PS1/PS2 rasterisers
// had no sub-pixel precision, so geometry visibly jitters as it moves. Affine
// texture mapping: they interpolated UVs in screen space without dividing by w,
// which warps textures across large triangles.
const PS2_VERT = `
uniform float uSnap;
varying vec2 vUvW;
varying float vW;
varying float vShade;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec4 clip = projectionMatrix * mv;

  // Snap to a coarse grid in normalised device space.
  vec3 ndc = clip.xyz / clip.w;
  ndc.xy = floor(ndc.xy * uSnap) / uSnap;
  clip.xyz = ndc * clip.w;
  gl_Position = clip;

  // Passing uv*w and w separately, then dividing in the fragment shader,
  // cancels the hardware's perspective correction — that's the warp.
  vUvW = uv * clip.w;
  vW = clip.w;

  // Flat per-vertex lighting, the way fixed-function hardware did it.
  vec3 n = normalize(normalMatrix * normal);
  vShade = 0.45 + 0.55 * max(dot(n, normalize(vec3(0.4, 0.8, 0.6))), 0.0);
}
`

const PS2_FRAG = `
precision mediump float;
uniform sampler2D uMap;
uniform float uLevels;
varying vec2 vUvW;
varying float vW;
varying float vShade;

void main() {
  vec3 c = texture2D(uMap, vUvW / vW).rgb * vShade;
  // Quantise to a shallow colour depth with an ordered-dither offset, the way
  // a 16-bit framebuffer would.
  float d = fract(dot(gl_FragCoord.xy, vec2(0.5, 0.25))) * (1.0 / uLevels);
  gl_FragColor = vec4(floor((c + d) * uLevels) / uLevels, 1.0);
}
`

function useSleeveGeometry(variant: CoverVariant) {
  return useMemo(() => {
    // The retro variant keeps hard corners; bevels are what modern renders have
    // and the era did not.
    if (variant === 'ps2') return new RoundedBoxGeometry(2.4, 2.4, 0.08, 1, 0)
    return new RoundedBoxGeometry(2.4, 2.4, 0.1, 4, 0.035)
  }, [variant])
}

function Sleeve({
  url,
  spin,
  sharp,
  variant,
}: {
  url: string
  spin: MutableRefObject<Spin>
  sharp: boolean
  variant: CoverVariant
}) {
  const group = useRef<Group>(null)
  const reduced = usePrefersReducedMotion()
  const { gl } = useThree()
  const geometry = useSleeveGeometry(variant)

  // crossOrigin is required: without it the texture taints the context and
  // WebGL refuses to sample it. Both cover hosts send `access-control-allow-
  // origin: *`, so anonymous is enough.
  const texture = useLoader(TextureLoader, url, (loader) => {
    loader.setCrossOrigin('anonymous')
  }) as Texture
  texture.colorSpace = SRGBColorSpace
  if (variant === 'ps2') {
    // Nearest sampling with no mipmaps — chunky, aliased, correct for the era.
    texture.magFilter = NearestFilter
    texture.minFilter = NearestFilter
    texture.generateMipmaps = false
  } else {
    // Anisotropy is the single biggest win here: the sleeve spends most of its
    // rotation at a grazing angle, where isotropic filtering smears the art.
    texture.anisotropy = gl.capabilities.getMaxAnisotropy()
  }
  texture.needsUpdate = true

  const retroMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: PS2_VERT,
        fragmentShader: PS2_FRAG,
        uniforms: {
          uMap: { value: texture },
          uSnap: { value: 110 },
          uLevels: { value: 22 },
        },
      }),
    [texture],
  )

  useEffect(() => () => retroMaterial.dispose(), [retroMaterial])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    const s = spin.current

    if (!s.dragging) {
      // Ease back toward the idle speed, so a flick carries its momentum for a
      // moment before the sleeve settles into its own rhythm again.
      const target = reduced ? 0 : AUTO_SPEED
      s.velocity += (target - s.velocity) * Math.min(1, delta * 1.2)
      s.angle += s.velocity * delta
    }
    g.rotation.y = s.angle

    const t = state.clock.elapsedTime
    g.position.y = reduced ? 0 : Math.sin(t * 0.7) * 0.09
    g.rotation.z = reduced ? 0 : Math.sin(t * 0.45) * 0.05

    // Grow/shrink in the scene rather than with a CSS transform on the canvas's
    // parent — scaling that parent would corrupt R3F's size measurement.
    const wanted = sharp ? 1 : BLURRED_SCALE
    g.scale.setScalar(g.scale.x + (wanted - g.scale.x) * Math.min(1, delta * 3))
  })

  return (
    <group ref={group}>
      {variant === 'ps2' ? (
        <mesh geometry={geometry} material={retroMaterial} />
      ) : (
        <mesh geometry={geometry}>
          <meshStandardMaterial map={texture} roughness={0.35} metalness={0.1} envMapIntensity={1.1} />
        </mesh>
      )}
    </group>
  )
}

export default function CoverStage3D({
  url,
  sharp,
  variant = 'studio',
}: {
  url: string
  sharp: boolean
  variant?: CoverVariant
}) {
  const spin = useRef<Spin>({ angle: 0, velocity: AUTO_SPEED, dragging: false })
  const [dragging, setDragging] = useState(false)
  const last = useRef(0)
  const retro = variant === 'ps2'

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    last.current = e.clientX
    spin.current.dragging = true
    setDragging(true)
  }

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!spin.current.dragging) return
    const dx = e.clientX - last.current
    last.current = e.clientX
    spin.current.angle += dx * 0.01
    // Feed the flick into the velocity so releasing mid-swipe keeps spinning.
    spin.current.velocity = dx * 0.6
  }

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    spin.current.dragging = false
    setDragging(false)
  }

  return (
    <div
      // absolute inset-0, not h-full/w-full: an out-of-flow host never adds to
      // its parent's size, so R3F's measure-parent-then-resize-canvas cycle
      // cannot run away even if an ancestor is content-sized.
      className="absolute inset-0 touch-none"
      style={{
        cursor: dragging ? 'grabbing' : 'grab',
        // The retro variant renders at a fraction of the resolution and is
        // scaled up by the compositor with no smoothing — that hard upscale is
        // most of the look.
        imageRendering: retro ? 'pixelated' : 'auto',
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <Canvas
        // frameloop="demand" hands pacing to FramePump. alpha keeps the page
        // pixel-transparent for OBS — never set a scene background here.
        frameloop="demand"
        dpr={retro ? 0.22 : [1, 2]}
        // Framed tight on purpose: the sleeve has to still read as a coloured
        // haze once the reveal-blur is on it, which is most of a round.
        camera={{ position: [0, 0, 3.3], fov: 42 }}
        gl={{
          alpha: true,
          antialias: !retro,
          powerPreference: 'low-power',
          ...(retro ? {} : { toneMapping: ACESFilmicToneMapping }),
        }}
      >
        <FramePump fps={dragging ? FPS_DRAG : sharp ? FPS_SHARP : FPS_BLURRED} />
        {retro ? (
          // The retro material lights itself per-vertex; scene lights would
          // undo the flat-shaded look.
          <Sleeve url={url} spin={spin} sharp={sharp} variant={variant} />
        ) : (
          <>
            <StudioEnvironment />
            <ambientLight intensity={0.25} />
            <directionalLight position={[3, 4, 3]} intensity={1.2} />
            {/* Cool rim from behind so the sleeve keeps an edge against dark footage. */}
            <directionalLight position={[-4, 1, -3]} intensity={0.5} color="#8ab4ff" />
            <Sleeve url={url} spin={spin} sharp={sharp} variant={variant} />
          </>
        )}
      </Canvas>
    </div>
  )
}
