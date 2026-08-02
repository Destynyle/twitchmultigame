import { lookupItunes } from './itunes'
import { cleanTitle } from './sanitize'
import type { LinkableSource, MusicSource } from './types'

/** A stable React key / dedup key for any source kind. */
export function sourceKey(source: MusicSource): string {
  switch (source.kind) {
    case 'youtube':
      return `yt:${source.videoId}`
    case 'spotify':
      return `sp:${source.trackId}`
    case 'itunes':
      return `it:${source.trackId}`
  }
}

// Parse a pasted URL/ID into a MusicSource. Supports YouTube and Spotify.
export function parseSource(input: string): LinkableSource | null {
  const s = input.trim()
  if (!s) return null

  // YouTube: youtu.be/<id>, youtube.com/watch?v=<id>, /embed/<id>, or bare 11-char id
  const yt =
    s.match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/) ||
    s.match(/^([A-Za-z0-9_-]{11})$/)
  if (yt) return { kind: 'youtube', videoId: yt[1]! }

  // Spotify: open.spotify.com/track/<id> or spotify:track:<id>
  const sp = s.match(/track[/:]([A-Za-z0-9]{22})/)
  if (sp) return { kind: 'spotify', trackId: sp[1]! }

  return null
}

/**
 * Apple Music song links carry the track id in `?i=`. Resolving one needs a
 * network call (the preview URL isn't in the link), so unlike parseSource this
 * is async and lives beside fetchMeta.
 */
export function parseAppleTrackId(input: string): number | null {
  const m = input.trim().match(/music\.apple\.com\/.*[?&]i=(\d+)/)
  const id = m ? Number(m[1]) : NaN
  return Number.isSafeInteger(id) ? id : null
}

// Cover/thumbnail URL for the overlay (blurred until found).
export function coverUrl(source: MusicSource): string | null {
  if (source.kind === 'youtube') {
    return `https://img.youtube.com/vi/${source.videoId}/hqdefault.jpg`
  }
  // iTunes art isn't derivable from the id — it's captured at search time and
  // stored on the track. Spotify's cover requires the oEmbed/API; its embed
  // renders its own art anyway.
  return null
}

// Best-effort metadata fetch from a pasted URL (no API key).
// YouTube oEmbed is public and CORS-enabled; Spotify oEmbed returns title only.
export async function fetchMeta(
  source: MusicSource,
): Promise<{ title?: string; artist?: string; cover?: string }> {
  try {
    if (source.kind === 'youtube') {
      const r = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${source.videoId}&format=json`,
      )
      if (!r.ok) return {}
      const j = (await r.json()) as { title?: string; author_name?: string; thumbnail_url?: string }
      return { title: j.title ? cleanTitle(j.title) : undefined, artist: j.author_name, cover: j.thumbnail_url }
    }
    if (source.kind === 'itunes') {
      const hit = await lookupItunes(source.trackId)
      if (!hit) return {}
      return {
        title: hit.title,
        ...(hit.artist ? { artist: hit.artist } : {}),
        ...(hit.cover ? { cover: hit.cover } : {}),
      }
    }
    const r = await fetch(
      `https://open.spotify.com/oembed?url=https://open.spotify.com/track/${source.trackId}`,
    )
    if (!r.ok) return {}
    const j = (await r.json()) as { title?: string; thumbnail_url?: string }
    return { title: j.title ? cleanTitle(j.title) : undefined, cover: j.thumbnail_url }
  } catch {
    return {}
  }
}
