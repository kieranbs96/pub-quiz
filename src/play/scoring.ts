import type { Game } from './rules'
import type { AutoMark } from './marking'

export type Mark = 'correct' | 'incorrect' | 'blank' | 'void' | 'pending'
// Where the game stands, for joker and bonus decisions.
export type Progress = {
  round: number
  visible: number
  plannedLast: number
  // Last round that counts; below plannedLast after an early finish.
  scoredLast: number
  discarded: number | null
}

// A ruling (host or ballot) settles a review and may overturn an automatic mark; a void beats all.
export function finalMark(
  auto: AutoMark,
  { voided, ruling, settled = false }: { voided: boolean; ruling?: boolean; settled?: boolean },
): Mark {
  if (voided) return 'void'
  if (ruling !== undefined) return ruling ? 'correct' : 'incorrect'
  if (auto === 'review') return settled ? 'incorrect' : 'pending'
  return auto
}

// Q91: majority of votes cast. Closes early once every eligible team has voted.
export function tallyBallot(
  votes: boolean[],
  { eligible, closed }: { eligible: number; closed: boolean },
) {
  if (eligible === 0) return 'incorrect' as const
  if (!closed && votes.length < eligible) return 'pending' as const
  const yes = votes.filter(Boolean).length
  return yes > votes.length - yes ? ('correct' as const) : ('incorrect' as const)
}

// One point per correct answer; the joker doubles the base, never a previous total.
export function roundScore(
  marks: Mark[],
  { joker, bonuses }: { joker: boolean; bonuses: boolean },
) {
  const base = marks.filter((mark) => mark === 'correct').length
  const bonus = joker && bonuses ? base : 0
  return { base, bonus, total: base + bonus }
}

const started = (round: number, at: Progress) =>
  round < at.round || (round === at.round && at.visible > 0)

// Q92: a team may reserve or change its joker until that round's first question appears.
export function canReserve(round: number, at: Progress) {
  return (
    round <= at.plannedLast && round !== at.discarded && !started(round, at) && round >= at.round
  )
}

// The round a joker doubles, once that is fixed. Discarded reservations are returned; any joker
// unused when the planned final round starts is applied to it automatically.
export function jokerRound(reserved: number | null, at: Progress) {
  const kept = reserved === at.discarded ? null : reserved
  if (kept !== null && started(kept, at)) return kept
  if (at.plannedLast !== at.discarded && started(at.plannedLast, at)) return at.plannedLast
  return null
}

// Q49: after an early finish, if any team's joker did not double a completed, scored round,
// nobody keeps a joker bonus.
export function bonusesStand(reservations: (number | null)[], at: Progress) {
  if (at.scoredLast >= at.plannedLast && at.discarded === null) return true
  return reservations.every((reserved) => {
    const used = jokerRound(reserved, at)
    return used !== null && used <= at.scoredLast && used !== at.discarded
  })
}

const progressOf = (game: Game): Progress => ({
  round: game.round,
  visible: game.visible,
  plannedLast: game.counts.length - 1,
  scoredLast: game.scoredLast,
  discarded: game.discarded,
})

// Totals over completed, scored rounds, rebuilt from final marks on every read.
export function gameScores(
  game: Game,
  marks: Record<number, Record<string, readonly Mark[]>>,
  reservations: Record<string, number | null>,
  jokersEnabled: boolean,
) {
  const at = progressOf(game)
  const done = (round: number) =>
    round <= game.scoredLast &&
    round !== game.discarded &&
    (round < game.round || game.stage === 'results' || game.status === 'finished')
  const bonuses = jokersEnabled && bonusesStand(Object.values(reservations), at)
  return Object.entries(reservations).map(([teamId, reserved]) => {
    const joker = jokerRound(reserved, at)
    const rounds = Object.keys(marks)
      .map(Number)
      .filter(done)
      .sort((x, y) => x - y)
      .map((round) => ({
        round,
        ...roundScore([...(marks[round]?.[teamId] ?? [])], { joker: joker === round, bonuses }),
        // Whether the joker was played on this round, even if it earned nothing.
        joker: joker === round,
      }))
    return { teamId, total: rounds.reduce((sum, r) => sum + r.total, 0), rounds }
  })
}
export type TeamScore = ReturnType<typeof gameScores>[number]
