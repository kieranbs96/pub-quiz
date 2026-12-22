import type { TeamScore } from './scoring'

type Row = {
  teamId: string
  rank: number
  total: number
  roundPoints: number | null
  joker: boolean
}

const rankAmong = (totals: number[], total: number) => 1 + totals.filter((t) => t > total).length

// Every team on the top total, when that total is shared; one team means no tie.
export function leaders(scores: TeamScore[]) {
  if (!scores.length) return []
  const top = Math.max(...scores.map((s) => s.total))
  return scores.filter((s) => s.total === top).map((s) => s.teamId)
}

// Q96/Q97: closest absolute distance wins. Silence counts as furthest; if nobody answered, repeat.
export function resolveTiebreak(
  contenders: string[],
  guesses: Record<string, number>,
  key: number,
) {
  const answered = contenders.filter((t) => guesses[t] !== undefined)
  if (!answered.length) return { outcome: 'repeat' as const, contenders }
  const distance = (t: string) => Math.abs(guesses[t]! - key)
  const best = Math.min(...answered.map(distance))
  const closest = answered.filter((t) => distance(t) === best)
  return closest.length === 1
    ? { outcome: 'winner' as const, winners: closest }
    : { outcome: 'tie' as const, contenders: closest }
}

// Q98: winners rank first (joint winners share it); everyone else is ranked by total behind them.
export function finalPlaces(scores: TeamScore[], winners: string[]) {
  const won = new Set(winners)
  const ordered = [...scores].sort(
    (a, b) => Number(won.has(b.teamId)) - Number(won.has(a.teamId)) || b.total - a.total,
  )
  return ordered.map((s) => ({
    teamId: s.teamId,
    rank: won.has(s.teamId)
      ? 1
      : 1 + ordered.filter((o) => won.has(o.teamId) || o.total > s.total).length,
    total: s.total,
  }))
}

// Rank change since before the latest counted round: positive means the team moved up.
export function withMovement<T extends Row>(rows: T[]) {
  const before = rows.map((r) => r.total - (r.roundPoints ?? 0))
  return rows.map((row, i) => ({ ...row, movement: rankAmong(before, before[i]!) - row.rank }))
}
