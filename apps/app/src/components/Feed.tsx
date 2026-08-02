import type { FeedEvent } from '../lib/types'

// A coloured left rule per event kind: scannable at a glance on an overlay
// without adding a second text colour to parse.
const COLOR: Record<FeedEvent['kind'], string> = {
  found: 'text-emerald-400 border-emerald-400/50',
  malus: 'text-rose-400 border-rose-400/50',
  featuring: 'text-cyan-400 border-cyan-400/50',
  streak: 'text-orange-400 border-orange-400/50',
  system: 'text-white/40 border-white/15',
}

export default function Feed({ events }: { events: FeedEvent[] }) {
  return (
    <div className="flex flex-col gap-1">
      {events.map((e) => (
        <div key={e.id} className={`animate-pop border-l-2 pl-2 text-sm ${COLOR[e.kind]}`}>
          {e.text}
        </div>
      ))}
    </div>
  )
}
