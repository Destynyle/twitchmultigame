import { searchItunes } from './itunes'
import { isSpotifyConnected, searchSpotifyTracks } from './spotify'
import type { MusicSource } from './types'

// A thin registry over the music catalogues the app can search, so the rest of
// the UI never branches on "which service".
//
// The point is that a streamer subscribed to Deezer, or to nothing at all, can
// still build and run a blindtest: iTunes needs no account from anybody, so it
// is always available. Spotify appears on top of that only once its owner has
// connected their own OAuth app, and adds their personal library.
//
// Adding Deezer later means one more entry here — its search needs no auth
// either, but no CORS, so it has to route through the room worker.

export interface TrackCandidate {
  source: MusicSource
  title: string
  artist: string | null
  cover?: string
  /** Disambiguates near-identical hits (same song, different release). */
  album?: string
}

export interface MusicProvider {
  readonly id: string
  readonly name: string
  /** Shown next to the name so the trade-off is visible where it's chosen. */
  readonly note: string
  /** How much of a track its sources can play. */
  readonly playback: 'preview' | 'full'
  /** False when the provider needs setup the user hasn't done yet. */
  available(): boolean
  search(query: string, limit?: number): Promise<TrackCandidate[]>
}

const itunes: MusicProvider = {
  id: 'itunes',
  name: 'iTunes',
  note: 'extraits 30s · aucun compte requis',
  playback: 'preview',
  available: () => true,
  search: (query, limit) => searchItunes(query, limit),
}

const spotify: MusicProvider = {
  id: 'spotify',
  name: 'Spotify',
  note: 'ta bibliothèque · son complet avec Premium',
  playback: 'full',
  available: isSpotifyConnected,
  async search(query, limit) {
    const hits = await searchSpotifyTracks(query, limit)
    return hits.map((h) => ({
      source: { kind: 'spotify' as const, trackId: h.trackId },
      title: h.title,
      artist: h.artist,
      ...(h.cover ? { cover: h.cover } : {}),
    }))
  },
}

export const PROVIDERS: MusicProvider[] = [itunes, spotify]

export function getProvider(id: string): MusicProvider {
  return PROVIDERS.find((p) => p.id === id) ?? itunes
}

/** Providers the user can actually search right now. */
export function availableProviders(): MusicProvider[] {
  return PROVIDERS.filter((p) => p.available())
}
