// Pure game transitions against an explicit server clock. No I/O and no browser time.
export const graceMs = 3_000
export const countdownMs = 30_000
export const hostLostMs = 60_000

export type Stage = 'intro' | 'answering' | 'finalising' | 'locked' | 'results'
export type Game = {
  status: 'playing' | 'finished'
  round: number
  counts: number[]
  stage: Stage
  visible: number
  countdownEndsAt: Date | null
  lockAt: Date | null
  pausedAt: Date | null
  pausedRemainingMs: number | null
  pauseReason: 'host' | 'manual' | null
  // Answers revealed in the current round, after locking.
  revealed: number
  // Last round that counts (lower after an early finish) and any discarded round.
  scoredLast: number
  discarded: number | null
}
export type HostCommand =
  | 'present'
  | 'countdown'
  | 'extend'
  | 'cancel'
  | 'close'
  | 'next'
  | 'pause'
  | 'resume'
  | 'reveal'
  | 'revealAll'
  | 'results'
  | 'end'
export type Refusal = { error: 'stage' | 'paused' | 'end' | 'finished' }

const later = (date: Date, ms: number) => new Date(date.getTime() + ms)

function finalise(game: Game, closedAt: Date): Game {
  return { ...game, stage: 'finalising', countdownEndsAt: null, lockAt: later(closedAt, graceMs) }
}

function pause(game: Game, at: Date, reason: 'host' | 'manual'): Game {
  const remaining = game.countdownEndsAt ? game.countdownEndsAt.getTime() - at.getTime() : null
  return { ...game, pausedAt: at, pausedRemainingMs: remaining, pauseReason: reason }
}

function resume(game: Game, at: Date): Game {
  const ends = game.pausedRemainingMs === null ? null : later(at, game.pausedRemainingMs)
  return {
    ...game,
    countdownEndsAt: ends,
    pausedAt: null,
    pausedRemainingMs: null,
    pauseReason: null,
  }
}

// Materialise everything that became due: countdown expiry, the lock, and host-loss pauses.
export function settle(game: Game, now: Date, { hostSeen }: { hostSeen: Date }): Game {
  if (game.status !== 'playing') return game
  const awayAt = later(hostSeen, hostLostMs)
  const hostPresent = awayAt > now
  let next = game
  if (next.pausedAt && next.pauseReason === 'host' && hostPresent) next = resume(next, now)
  if (!next.pausedAt && next.stage === 'answering' && next.countdownEndsAt) {
    const expires = next.countdownEndsAt
    if (!hostPresent && awayAt < expires) next = pause(next, awayAt, 'host')
    else if (expires <= now) next = finalise(next, expires)
  }
  if (!next.pausedAt && !hostPresent && (next.stage === 'intro' || next.stage === 'answering'))
    next = pause(next, awayAt, 'host')
  if (next.stage === 'finalising' && next.lockAt && next.lockAt <= now)
    next = { ...next, stage: 'locked', lockAt: next.lockAt }
  return next
}

function presentNext(game: Game): Game | Refusal {
  if (game.stage !== 'intro' && game.stage !== 'answering') return { error: 'stage' }
  if (game.visible >= (game.counts[game.round] ?? 0)) return { error: 'end' }
  return { ...game, stage: 'answering', visible: game.visible + 1 }
}

function nextRound(game: Game): Game | Refusal {
  if (game.stage !== 'results') return { error: 'stage' }
  if (game.round >= game.scoredLast) return { ...game, status: 'finished' }
  return { ...game, round: game.round + 1, stage: 'intro', visible: 0, revealed: 0, lockAt: null }
}

function reveal(game: Game, all: boolean): Game | Refusal {
  if (game.stage !== 'locked') return { error: 'stage' }
  if (game.revealed >= game.visible) return { error: 'end' }
  return { ...game, revealed: all ? game.visible : game.revealed + 1 }
}

// Q49: keep the current round (it is marked and finishes the quiz) or discard it.
function endEarly(game: Game, discard: boolean): Game | Refusal {
  const unplayed = game.stage === 'intro' && game.visible === 0
  // Published results are final: a round at its results stage can only be kept (Q49).
  if ((discard && game.stage !== 'results') || unplayed) {
    return {
      ...game,
      status: 'finished',
      scoredLast: game.round - 1,
      discarded: discard && !unplayed ? game.round : null,
      countdownEndsAt: null,
      pausedAt: null,
      pausedRemainingMs: null,
      pauseReason: null,
    }
  }
  const kept = { ...game, scoredLast: game.round }
  return game.stage === 'results' ? { ...kept, status: 'finished' } : kept
}

// Host commands apply to an already settled game.
export function apply(
  game: Game,
  command: { action: HostCommand; discard?: boolean },
  now: Date,
): Game | Refusal {
  if (game.status !== 'playing') return { error: 'finished' }
  const answering = game.stage === 'answering'
  const counting = answering && !!game.countdownEndsAt
  switch (command.action) {
    case 'end':
      return endEarly(game, command.discard ?? false)
    case 'resume':
      return game.pausedAt ? resume(game, now) : { error: 'stage' }
    case 'pause':
      if (game.stage !== 'intro' && !answering) return { error: 'stage' }
      return game.pausedAt ? { error: 'paused' } : pause(game, now, 'manual')
  }
  if (game.pausedAt) return { error: 'paused' }
  switch (command.action) {
    case 'present':
      return presentNext(game)
    case 'countdown':
      return answering && !counting && game.visible > 0
        ? { ...game, countdownEndsAt: later(now, countdownMs) }
        : { error: 'stage' }
    case 'extend':
      return counting
        ? { ...game, countdownEndsAt: later(game.countdownEndsAt!, countdownMs) }
        : { error: 'stage' }
    case 'cancel':
      return counting ? { ...game, countdownEndsAt: null } : { error: 'stage' }
    case 'close':
      return answering && game.visible > 0 ? finalise(game, now) : { error: 'stage' }
    case 'next':
      return nextRound(game)
    case 'reveal':
      return reveal(game, false)
    case 'revealAll':
      return reveal(game, true)
    case 'results':
      // The store additionally requires every review and ballot to be settled.
      return game.stage === 'locked' && game.revealed >= game.visible
        ? { ...game, stage: 'results' }
        : { error: 'stage' }
  }
}

// Mirrors the SQL guard on saves; used for views so devices know when to stop editing.
export function acceptsAnswers(game: Game) {
  return (
    game.status === 'playing' &&
    !game.pausedAt &&
    (game.stage === 'answering' || game.stage === 'finalising')
  )
}
