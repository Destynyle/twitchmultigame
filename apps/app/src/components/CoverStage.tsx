import { Component, Suspense, lazy, type ReactNode } from 'react'
import type { CoverMode } from '../lib/settings'
import type { CoverVariant } from './CoverStage3D'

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

/**
 * Which renderer the overlay should use. The plain image is the default and
 * pulls in nothing; `studio` is opt-in from the settings; the PS2 theme brings
 * its own renderer because that look *is* the theme.
 */
function pickVariant(theme: string, mode: CoverMode): CoverVariant | null {
  if (theme === 'ps2') return 'ps2'
  return mode === 'studio' ? 'studio' : null
}

export default function CoverStage({
  url,
  sharp,
  theme,
  mode,
}: {
  url: string
  sharp: boolean
  theme: string
  mode: CoverMode
}) {
  const variant = pickVariant(theme, mode)
  // The blur is the game mechanic: until the track is found the art has to be
  // unrecognizable. Keeping it as a CSS filter on the wrapper (rather than a
  // post-processing pass) means the 3D and 2D paths are masked identically.
  // Tuned for the 3D path: blurring a transparent canvas spreads its alpha too,
  // so the 2D image's 90px would dissolve the sleeve into nothing. A tighter
  // radius over a larger scale keeps a coloured haze on screen through the
  // guessing phase while still destroying every recognisable feature — at 64px
  // over a ~400px sleeve, roughly a sixth of its width, nothing survives.
  //
  // No `scale` here, deliberately. R3F measures its parent with
  // getBoundingClientRect, which includes ancestor transforms — a CSS scale on
  // this wrapper inflates the measurement and the canvas is sized 1.5x too
  // large. The blurred state gets its extra spread from the 3D group instead
  // (see CoverStage3D), and from the img's own transform on the 2D path, which
  // is a leaf and safe to scale.
  const veil = sharp ? 'blur-0 brightness-100' : 'blur-[64px] brightness-90 saturate-150'

  const flat = (
    <img
      src={url}
      alt=""
      className={`max-h-full max-w-full rounded-2xl object-contain shadow-[0_40px_80px_-30px_rgb(0_0_0/0.95)] ring-1 ring-white/10 transition-transform duration-700 ${
        sharp ? 'scale-100' : 'scale-150'
      }`}
    />
  )

  // Absolutely positioned inside the (relative) stage, and sized only from
  // definite values. This is load-bearing, not styling: R3F sizes its canvas by
  // measuring the parent, so if that parent's height comes from a percentage
  // chain resolving against content-sized ancestors, the measurement feeds back
  // into layout and the canvas grows without bound (it reached 63000px before
  // this was pinned down). Taking the whole thing out of flow means the canvas
  // can never contribute to the size it is measured against.
  //
  // `bottom-28` reserves the strip where the answer slots are pinned, replacing
  // the translate that used to fight the reveal transform for the same result.
  // `inset-y-0` rather than `h-full`, and no grid centring on the parent. Same
  // trap as the canvas: a grid/flex row sizes to its content first, so a
  // percentage height inside it resolves against the content — the 1000px
  // artwork made the square 1000px and it overflowed the stage. Anchoring both
  // edges makes the height definite whatever the content is. The X translate is
  // safe: it moves the box without changing the width and height R3F measures.
  return (
    <div className="absolute inset-x-0 top-0 bottom-28">
      <div
        className={`absolute inset-y-0 left-1/2 aspect-square -translate-x-1/2 transition-all duration-700 ${veil}`}
      >
        {variant && hasWebGL() ? (
          <CoverBoundary fallback={flat}>
            <Suspense fallback={flat}>
              <CoverStage3D url={url} sharp={sharp} variant={variant} />
            </Suspense>
          </CoverBoundary>
        ) : (
          <span className="grid h-full w-full place-items-center">{flat}</span>
        )}
      </div>
    </div>
  )
}
