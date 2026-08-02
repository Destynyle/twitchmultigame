import type { ViewerScore } from '../lib/types'

export default function Leaderboard({
  rows,
  onAdjust,
}: {
  rows: ViewerScore[]
  onAdjust?: (username: string, delta: number) => void
}) {
  if (rows.length === 0) {
    return <div className="text-sm text-white/40">Pas encore de score</div>
  }
  return (
    <ol className="flex flex-col gap-1">
      {rows.map((r, i) => (
        <li
          key={r.username}
          // The podium gets a warmer surface and a coloured rank — the three
          // rows a viewer actually scans for should read at a glance on stream.
          className={`tile flex items-center gap-2 px-3 py-1.5 text-sm ${
            i < 3 ? 'lb-podium' : ''
          }`}
        >
          <span className={`num w-6 text-center ${RANK_COLOR[i] ?? 'text-white/35'}`}>
            {MEDAL[i] ?? i + 1}
          </span>
          <span className="flex-1 truncate font-medium">{r.displayName}</span>
          {r.streak > 1 && (
            <span className="num text-xs text-orange-400">🔥{r.streak}</span>
          )}
          <span className="num tabular-nums">{r.points}</span>
          {onAdjust && (
            <span className="ml-1 flex gap-1">
              <button
                onClick={() => onAdjust(r.username, -1)}
                className="rounded bg-white/10 px-1.5 leading-5 transition-colors hover:bg-rose-500/40"
              >
                −
              </button>
              <button
                onClick={() => onAdjust(r.username, 1)}
                className="rounded bg-white/10 px-1.5 leading-5 transition-colors hover:bg-emerald-500/40"
              >
                +
              </button>
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

const MEDAL = ['🥇', '🥈', '🥉']
const RANK_COLOR = ['text-amber-300', 'text-slate-200', 'text-orange-300']
