import { cleanTitle } from './sanitize'
import type { MusicSource } from './types'

// Apple's iTunes Search API — the one universal music source in this app.
//
// It needs no key, no OAuth app and no subscription from anyone, and it answers
// CORS from the browser, so it runs entirely client-side like the rest of the
// game. That makes it the fallback that works for every streamer whatever
// they're subscribed to, where Spotify needs their own OAuth app (and stopped
// serving preview URLs to new apps in November 2024) and Deezer would need a
// proxy plus hourly re-resolution of its signed preview links.
//
// The trade-off is 30 seconds of audio. For a blindtest that is usually the
// whole round anyway.

const SEARCH = 'https://itunes.apple.com/search'

export interface ItunesHit {
  source: Extract<MusicSource, { kind: 'itunes' }>
  title: string
  artist: string | null
  cover?: string
  /** Album name — iTunes returns the same song once per release, and the album
   *  is usually the only thing that tells a studio cut from a live or a
   *  compilation. Shown in the picker; not stored on the track. */
  album?: string
}

/**
 * iTunes artwork URLs carry their size in the filename, so a bigger one is a
 * string edit away. 1000px matches the overlay canvas at high DPI without the
 * 300kB that 1400px costs; the 3D sleeve visibly suffers below that.
 */
function artwork(url: string | undefined, px: number): string | undefined {
  return url?.replace(/\/\d+x\d+bb\./, `/${px}x${px}bb.`)
}

interface RawResult {
  trackId?: number
  trackName?: string
  artistName?: string
  previewUrl?: string
  artworkUrl100?: string
  collectionName?: string
}

export async function searchItunes(query: string, limit = 6): Promise<ItunesHit[]> {
  const q = query.trim()
  if (!q) return []
  const params = new URLSearchParams({
    term: q,
    entity: 'song',
    limit: String(Math.min(25, Math.max(1, limit))),
  })
  const res = await fetch(`${SEARCH}?${params}`)
  if (!res.ok) throw new Error(`Recherche iTunes indisponible (${res.status})`)
  const json = (await res.json()) as { results?: RawResult[] }
  return (json.results ?? [])
    // A result without a preview is useless here — there'd be nothing to play.
    .filter((r): r is RawResult & { trackId: number; previewUrl: string; trackName: string } =>
      Boolean(r.trackId && r.previewUrl && r.trackName),
    )
    .map((r) => ({
      source: { kind: 'itunes' as const, trackId: r.trackId, previewUrl: r.previewUrl },
      title: cleanTitle(r.trackName),
      artist: r.artistName ?? null,
      ...(artwork(r.artworkUrl100, 1000) ? { cover: artwork(r.artworkUrl100, 1000)! } : {}),
      ...(r.collectionName ? { album: r.collectionName } : {}),
    }))
}

/**
 * Resolve a single track by its iTunes id — used when a pasted Apple Music link
 * gives us an id but no metadata.
 */
export async function lookupItunes(trackId: number): Promise<ItunesHit | null> {
  const res = await fetch(`https://itunes.apple.com/lookup?id=${trackId}&entity=song`)
  if (!res.ok) return null
  const json = (await res.json()) as { results?: RawResult[] }
  const r = json.results?.find((x) => x.trackId === trackId && x.previewUrl && x.trackName)
  if (!r) return null
  const cover = artwork(r.artworkUrl100, 1000)
  return {
    source: { kind: 'itunes', trackId: r.trackId!, previewUrl: r.previewUrl! },
    title: cleanTitle(r.trackName!),
    artist: r.artistName ?? null,
    ...(cover ? { cover } : {}),
    ...(r.collectionName ? { album: r.collectionName } : {}),
  }
}
