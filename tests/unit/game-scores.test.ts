import { expect, test } from 'vitest'
import { gameScores } from '../../src/play/scoring'
import type { Game } from '../../src/play/rules'

const game = (patch: Partial<Game> = {}): Game => ({
  status: 'playing',
  round: 1,
  counts: [3, 3, 3],
  stage: 'results',
  visible: 3,
  countdownEndsAt: null,
  lockAt: null,
  pausedAt: null,
  pausedRemainingMs: null,
  pauseReason: null,
  revealed: 3,
  scoredLast: 2,
  discarded: null,
  ...patch,
})
const marks = {
  0: { a: ['correct', 'correct', 'incorrect'], b: ['correct', 'blank', 'blank'] },
  1: { a: ['correct', 'incorrect', 'incorrect'], b: ['correct', 'correct', 'correct'] },
} as const

test('totals count completed rounds only, with each team’s joker doubling its round', () => {
  const scores = gameScores(game(), marks, { a: 0, b: 1 }, true)
  expect(scores).toEqual([
    {
      teamId: 'a',
      total: 5,
      rounds: [
        { round: 0, base: 2, bonus: 2, total: 4, joker: true },
        { round: 1, base: 1, bonus: 0, total: 1, joker: false },
      ],
    },
    {
      teamId: 'b',
      total: 7,
      rounds: [
        { round: 0, base: 1, bonus: 0, total: 1, joker: false },
        { round: 1, base: 3, bonus: 3, total: 6, joker: true },
      ],
    },
  ])
  // Mid-round (not yet at results) the current round is not counted.
  const live = gameScores(game({ stage: 'answering' }), marks, { a: 0, b: 1 }, true)
  expect(live.map((s) => s.total)).toEqual([4, 1])
})

test('discarded rounds never count, and an early finish with an unused joker drops all bonuses', () => {
  const ended = game({ status: 'finished', scoredLast: 0, discarded: 1 })
  expect(gameScores(ended, marks, { a: 0, b: 1 }, true).map((s) => s.total)).toEqual([2, 1])
  expect(gameScores(game(), marks, { a: 0, b: 1 }, false).map((s) => s.total)).toEqual([3, 4])
})

test('each round row says whether that team played its joker there, even on zero points', () => {
  const zero = { 0: { a: ['incorrect', 'incorrect', 'incorrect'] } } as const
  const [a] = gameScores(game({ round: 0 }), zero, { a: 0 }, true)
  expect(a?.rounds[0]).toMatchObject({ base: 0, bonus: 0, joker: true })
})
