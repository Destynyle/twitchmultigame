import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { Group, SRGBColorSpace, TextureLoader } from 'three'

// The overlay's cover art as a floating 3D sleeve: slow auto-spin, gentle bob,
// drag to turn it by hand.
//
// Lazy-loaded from Overlay — three + @react-three/fiber are ~235 kB gzip, and
// only this page pays for them. Deliberately no drei: the CSP forbids CDN
// fetches (its Environment/HDRI presets would be blocked), and OrbitControls is
// more than a single draggable mesh needs.
//
// NOTE on the drag: an OBS browser source receives no pointer events unless you
// right-click the source → Interact. The auto-spin is therefore the baseline —
// what viewers actually see — and dragging is a bonus wherever a mouse exists
// (a normal browser tab, or that Interact window).

/** Radians per second of idle rotation. */
const AUTO_SPEED = 0.45
/** Rendered frames per second, blurred vs revealed — see FramePump. */
const FPS_BLURRED = 8
const FPS_SHARP = 30
const FPS_DRAG = 60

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

/** Extra spread while the cover is masked, so the blur has more to smear. */
const BLURRED_SCALE = 1.45

function Sleeve({ url, spin, sharp }: { url: string; spin: MutableRefObject<Spin>; sharp: boolean }) {
  const group = useRef<Group>(null)
  const reduced = usePrefersReducedMotion()

  // crossOrigin is required: without it the texture taints the context and
  // WebGL refuses to sample it. Both cover hosts send `access-control-allow-
  // origin: *`, so anonymous is enough.
  const texture = useLoader(TextureLoader, url, (loader) => {
    loader.setCrossOrigin('anonymous')
  })
  texture.colorSpace = SRGBColorSpace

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
      <mesh>
        <boxGeometry args={[2.4, 2.4, 0.08]} />
        {/* Faces 0-3 are the sleeve's edges, 4/5 its front and back. */}
        <meshStandardMaterial attach="material-0" color="#0b0a12" roughness={0.8} />
        <meshStandardMaterial attach="material-1" color="#0b0a12" roughness={0.8} />
        <meshStandardMaterial attach="material-2" color="#0b0a12" roughness={0.8} />
        <meshStandardMaterial attach="material-3" color="#0b0a12" roughness={0.8} />
        <meshStandardMaterial attach="material-4" map={texture} roughness={0.45} metalness={0.15} />
        <meshStandardMaterial attach="material-5" map={texture} roughness={0.45} metalness={0.15} />
      </mesh>
    </group>
  )
}

export default function CoverStage3D({ url, sharp }: { url: string; sharp: boolean }) {
  const spin = useRef<Spin>({ angle: 0, velocity: AUTO_SPEED, dragging: false })
  const [dragging, setDragging] = useState(false)
  const last = useRef(0)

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
      style={{ cursor: dragging ? 'grabbing' : 'grab' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <Canvas
        // frameloop="demand" hands pacing to FramePump. alpha keeps the page
        // pixel-transparent for OBS — never set a scene background here.
        frameloop="demand"
        dpr={[1, 1.5]}
        // Framed tight on purpose: the sleeve has to still read as a coloured
        // haze once the 90px reveal-blur is on it, which is most of a round.
        camera={{ position: [0, 0, 3.3], fov: 42 }}
        gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      >
        <FramePump fps={dragging ? FPS_DRAG : sharp ? FPS_SHARP : FPS_BLURRED} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[3, 4, 3]} intensity={1.7} />
        {/* Cool rim from behind so the sleeve keeps an edge against dark footage. */}
        <directionalLight position={[-4, 1, -3]} intensity={0.8} color="#8ab4ff" />
        <Sleeve url={url} spin={spin} sharp={sharp} />
      </Canvas>
    </div>
  )
}
