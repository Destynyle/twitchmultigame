import { useEffect, useRef, useState } from 'react'
import type { MusicSource } from '../lib/types'
import { getPlaybackMode, getSpotifyDevice } from '../lib/playback'
import { playTrack, pausePlayback } from '../lib/spotify'

// Unified player. YouTube uses the IFrame API for programmatic play/pause/seek;
// Spotify uses its embed (playback control limited to the embed's own UI).

declare global {
  interface Window {
    YT?: any
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytApiPromise: Promise<void> | null = null
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve()
  if (ytApiPromise) return ytApiPromise
  ytApiPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prev?.()
      resolve()
    }
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(tag)
  })
  return ytApiPromise
}

export default function Player({ source, active }: { source: MusicSource | null; active: boolean }) {
  if (!source) {
    return (
      <div className="panel grid h-44 place-items-center text-sm text-white/40">Aucune piste</div>
    )
  }
  if (source.kind === 'youtube') {
    return <YouTubePlayer videoId={source.videoId} active={active} />
  }
  if (source.kind === 'itunes') {
    return <PreviewPlayer url={source.previewUrl} active={active} />
  }
  // Spotify: Connect mode drives the desktop app (full song, VOD-safe via OBS);
  // otherwise fall back to the 30s embed.
  if (getPlaybackMode() === 'connect') {
    return <SpotifyConnectPlayer trackId={source.trackId} active={active} />
  }
  return (
    <iframe
      title="spotify"
      className="h-44 w-full rounded-xl shadow-[0_18px_40px_-18px_rgb(0_0_0/0.9)] ring-1 ring-white/10"
      src={`https://open.spotify.com/embed/track/${source.trackId}?utm_source=blindtest`}
      allow="autoplay; encrypted-media"
    />
  )
}

/**
 * Plain 30s preview played through an <audio> element we own. Unlike the
 * Spotify embed there is no third-party UI and no iframe: the round controls
 * playback exactly, restarting from zero each time so every viewer hears the
 * same opening bars.
 */
function PreviewPlayer({ url, active }: { url: string; active: boolean }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (active) {
      el.currentTime = 0
      el.play().catch((e: unknown) => setError((e as Error).message))
    } else {
      el.pause()
    }
  }, [url, active])

  return (
    <div className="panel relative flex h-44 flex-col items-center justify-center gap-2 overflow-hidden text-center">
      <audio
        ref={ref}
        src={url}
        preload="auto"
        onTimeUpdate={(e) => {
          const el = e.currentTarget
          setProgress(el.duration ? el.currentTime / el.duration : 0)
        }}
        onError={() => setError('Extrait indisponible')}
      />
      <div className={`text-2xl ${active ? 'animate-pulse' : ''}`}>{active ? '▶️' : '⏸️'}</div>
      <div className="display text-sm">Extrait 30s</div>
      <div className="text-xs text-white/40">Aucun compte requis · lecture dans l'onglet</div>
      {error && <div className="mt-1 max-w-xs px-3 text-xs text-rose-400">{error}</div>}
      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/5">
        <div
          className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-[width] duration-200"
          style={{ width: `${progress * 100}%` }}
        />
      </div>
    </div>
  )
}

function SpotifyConnectPlayer({ trackId, active }: { trackId: string; active: boolean }) {
  const [error, setError] = useState('')
  const device = getSpotifyDevice()

  useEffect(() => {
    let cancelled = false
    if (active) {
      // Only the play path surfaces errors (no device / not Premium / re-auth).
      playTrack(trackId, device?.id)
        .then(() => !cancelled && setError(''))
        .catch((e) => !cancelled && setError((e as Error).message))
    } else {
      // Pause is best-effort; stay quiet when idle (e.g. no active device yet).
      void pausePlayback(device?.id).catch(() => {})
    }
    return () => {
      cancelled = true
    }
    // Re-issue on track change or play/pause toggle. device id read once per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId, active])

  return (
    <div className="panel flex h-44 flex-col items-center justify-center gap-1 text-center [--surface-top:rgb(29_185_84/0.16)] [--surface-bottom:rgb(29_185_84/0.04)]">
      <div className={`text-2xl ${active ? 'animate-pulse' : ''}`}>{active ? '▶️' : '⏸️'}</div>
      <div className="display text-sm text-[#1DB954]">Lecture sur l'app Spotify</div>
      <div className="text-xs text-white/40">
        {device ? `Appareil : ${device.name}` : 'Appareil actif'} · son complet
      </div>
      {error ? (
        <div className="mt-1 max-w-xs px-3 text-xs text-rose-400">{error}</div>
      ) : (
        <div className="text-[10px] text-white/30">Route ce son vers une piste OBS hors-VOD (voir Guide)</div>
      )}
    </div>
  )
}

function YouTubePlayer({ videoId, active }: { videoId: string; active: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<any>(null)
  const readyRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    loadYouTubeApi().then(() => {
      if (cancelled || !hostRef.current) return
      playerRef.current = new window.YT.Player(hostRef.current, {
        videoId,
        playerVars: { autoplay: 1, controls: 1, rel: 0 },
        events: { onReady: () => (readyRef.current = true) },
      })
    })
    return () => {
      cancelled = true
      playerRef.current?.destroy?.()
      playerRef.current = null
      readyRef.current = false
    }
    // Recreate the player when the track changes.
  }, [videoId])

  useEffect(() => {
    const p = playerRef.current
    if (!p || !readyRef.current) return
    if (active) p.playVideo?.()
    else p.pauseVideo?.()
  }, [active])

  return (
    <div className="h-44 w-full overflow-hidden rounded-xl shadow-[0_18px_40px_-18px_rgb(0_0_0/0.9)] ring-1 ring-white/10">
      <div ref={hostRef} className="h-full w-full" />
    </div>
  )
}
