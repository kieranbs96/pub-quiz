import { Sparkles } from 'lucide-react'
import type { GameView } from '@/src/play/view'
import type { OpenLobby } from '@/src/rooms/view'
import { swatches } from '../lobby/team-form'

type Rows = (NonNullable<NonNullable<GameView['display']>['standings']>[number] & {
  movement?: number
})[]

// Direction in words as well as an arrow, never colour alone.
function Movement({ by }: { by: number | undefined }) {
  if (by === undefined) return null
  if (by === 0) return <span className="text-subtle">no change</span>
  return (
    <span className={by > 0 ? 'text-(--success)' : 'text-accent'}>
      <span aria-hidden>{by > 0 ? '▲' : '▼'}</span> {by > 0 ? 'up' : 'down'} {Math.abs(by)}
    </span>
  )
}
const crowded = 10

// Shared ranks read "=1" so a tie is never implied to be broken.
function rankLabel(rows: Rows, rank: number) {
  return rows.filter((r) => r.rank === rank).length > 1 ? `=${rank}` : String(rank)
}

function Table({
  rows,
  all,
  teams,
  latest,
  caption,
  size,
}: {
  rows: Rows
  all: Rows
  teams: OpenLobby['teams']
  latest: string
  caption: string
  size: string
}) {
  const byId = new Map(teams.map((t) => [t.id, t]))
  return (
    <table className={`w-full text-left ${size}`}>
      <caption className="sr-only">{caption}</caption>
      <thead className="label text-subtle">
        <tr>
          <th scope="col" className="w-[6ch] py-1 whitespace-nowrap">
            Rank
          </th>
          <th scope="col" className="py-1">
            Team
          </th>
          <th scope="col" className="py-1 text-right whitespace-nowrap">
            {latest}
          </th>
          <th scope="col" className="py-1 text-right">
            <span className="sr-only">Movement</span>
          </th>
          <th scope="col" className="py-1 text-right">
            Total
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const team = byId.get(row.teamId)
          return (
            <tr
              key={row.teamId}
              className="border-t-2"
              style={{
                borderColor: team ? swatches[team.colour as keyof typeof swatches] : undefined,
              }}
            >
              <td className="py-[0.6vh] pr-4 font-mono font-semibold whitespace-nowrap tabular-nums">
                {rankLabel(all, row.rank)}
              </td>
              <th scope="row" className="py-[0.6vh] pr-4 font-display font-bold">
                <span aria-hidden className="mr-3">
                  {team?.emoji}
                </span>
                {team?.name}
                {row.joker && (
                  <span className="ml-3 inline-flex items-center gap-1 align-middle text-[0.6em] text-(--highlight)">
                    <Sparkles size="1em" aria-hidden /> Joker
                  </span>
                )}
              </th>
              <td className="py-[0.6vh] text-right font-mono tabular-nums">
                {row.roundPoints ?? '–'}
              </td>
              <td className="py-[0.6vh] pl-4 text-right text-[0.7em] whitespace-nowrap">
                <Movement by={row.movement} />
              </td>
              <td className="py-[0.6vh] text-right font-mono text-[1.15em] font-semibold tabular-nums">
                {row.total}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// Up to 20 teams must fit a TV without scrolling: large rooms split into two compact columns.
export function Standings({
  rows,
  teams,
  title,
  latest,
  compact = false,
}: {
  rows: Rows
  teams: OpenLobby['teams']
  title: string
  latest: string
  compact?: boolean
}) {
  const split = rows.length > crowded && !compact
  const size =
    compact || rows.length > crowded
      ? 'text-[clamp(1rem,1.5vw,2.75rem)]'
      : 'text-[clamp(1.25rem,2.2vw,4rem)]'
  const half = Math.ceil(rows.length / 2)
  return (
    <section aria-labelledby="standings-heading" className="grid gap-[2vh]">
      <h2
        id="standings-heading"
        className="font-display text-[clamp(1.75rem,3.5vw,6rem)] font-bold"
      >
        {title}
      </h2>
      {split ? (
        <div className="grid gap-[3vw] lg:grid-cols-2">
          <Table
            rows={rows.slice(0, half)}
            all={rows}
            teams={teams}
            latest={latest}
            caption={`${title}, part 1`}
            size={size}
          />
          <Table
            rows={rows.slice(half)}
            all={rows}
            teams={teams}
            latest={latest}
            caption={`${title}, part 2`}
            size={size}
          />
        </div>
      ) : (
        <Table rows={rows} all={rows} teams={teams} latest={latest} caption={title} size={size} />
      )}
    </section>
  )
}
