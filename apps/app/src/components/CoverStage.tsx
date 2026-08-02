import { Component, Suspense, lazy, type ReactNode } from 'react'

// The overlay's cover slot. Renders the 3D sleeve when the machine can run it,
// and the plain <img> otherwise — same blur/reveal semantics either way, so the
// game reads identically whichever path is taken.

const CoverStage3D = lazy(() => import('./CoverStage3D'))

let webgl: boolean | null = null
function hasWebGL(): boolean {
  if (webgl !== null) return webgl
  try {
    const c = document.createElement('canvas')
    webgl = Boolean(c.getContext('webgl') ?? c.getContext('experimental-webgl'))
  } catch {
    webgl = false
  }
  return webgl
}

/**
 * Anything the 3D path can throw — a failed texture fetch, a lost context, a
 * driver that refuses the shader — drops back to the flat cover rather than
 * blanking the overlay mid-stream.
 */
class CoverBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function CoverStage({ url, sharp }: { url: string; sharp: boolean }) {
  // The blur is the game mechanic: until the track is found the art has to be
  // unrecognizable. Keeping it as a CSS filter on the wrapper (rather than a
  // post-processing pass) means the 3D and 2D paths are masked identically.
  // Tuned for the 3D path: blurring a transparent canvas spreads its alpha too,
  // so the 2D image's 90px would dissolve the sleeve into nothing. A tighter
  // radius over a larger scale keeps a coloured haze on screen through the
  // guessing phase while still destroying every recognisable feature — at 64px
  // over a ~400px sleeve, roughly a sixth of its width, nothing survives.
  const veil = sharp
    ? 'blur-0 scale-100 brightness-100'
    : 'blur-[64px] scale-150 brightness-90 saturate-150'

  const flat = (
    <img
      src={url}
      alt=""
      className="max-h-full max-w-full rounded-2xl object-contain shadow-[0_40px_80px_-30px_rgb(0_0_0/0.95)] ring-1 ring-white/10"
    />
  )

  // Two wrappers on purpose: the outer one only positions (lifting the sleeve
  // clear of the answer slots pinned to the bottom of the stage), the inner one
  // owns the reveal transform. Stacking translate and scale on one element
  // makes the blur transition fight the offset.
  return (
    <div className="grid h-[60vh] max-h-full w-[60vh] max-w-full -translate-y-10 place-items-center">
      <div className={`h-full w-full transition-all duration-700 ${veil} grid place-items-center`}>
        {hasWebGL() ? (
          <CoverBoundary fallback={flat}>
            <Suspense fallback={flat}>
              <CoverStage3D url={url} sharp={sharp} />
            </Suspense>
          </CoverBoundary>
        ) : (
          flat
        )}
      </div>
    </div>
  )
}
