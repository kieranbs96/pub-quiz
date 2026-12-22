import { expect, test } from 'vitest'
import {
  bonusesStand,
  canReserve,
  finalMark,
  jokerRound,
  roundScore,
  tallyBallot,
  type Progress,
} from '../../src/play/scoring'

const at = (patch: Partial<Progress> = {}): Progress => ({
  round: 0,
  visible: 0,
  plannedLast: 4,
  scoredLast: 4,
  discarded: null,
  ...patch,
})

test('a voided question scores nothing; review waits for a ruling unless settled automatically', () => {
  expect(finalMark('correct', { voided: true })).toBe('void')
  expect(finalMark('review', { voided: false })).toBe('pending')
  expect(finalMark('review', { voided: false, ruling: true })).toBe('correct')
  expect(finalMark('review', { voided: false, ruling: false })).toBe('incorrect')
  expect(finalMark('review', { voided: false, settled: true })).toBe('incorrect')
  expect(finalMark('blank', { voided: false })).toBe('blank')
  expect(finalMark('incorrect', { voided: false, ruling: true })).toBe('correct')
})

test('Q91: majority of votes cast; ties and silence keep the automatic result; no voters means automatic', () => {
  expect(tallyBallot([true, true, false], { eligible: 5, closed: true })).toBe('correct')
  expect(tallyBallot([true, false], { eligible: 5, closed: true })).toBe('incorrect')
  expect(tallyBallot([], { eligible: 5, closed: true })).toBe('incorrect')
  expect(tallyBallot([true], { eligible: 5, closed: false })).toBe('pending')
  expect(tallyBallot([true, true], { eligible: 2, closed: false })).toBe('correct')
  expect(tallyBallot([], { eligible: 0, closed: false })).toBe('incorrect')
})

test('double points are raw, and recalculating never compounds', () => {
  const marks = ['correct', 'correct', 'void', 'incorrect', 'blank', 'correct'] as const
  expect(roundScore([...marks], { joker: false, bonuses: true })).toEqual({
    base: 3,
    bonus: 0,
    total: 3,
  })
  expect(roundScore([...marks], { joker: true, bonuses: true })).toEqual({
    base: 3,
    bonus: 3,
    total: 6,
  })
  expect(roundScore([...marks], { joker: true, bonuses: false })).toEqual({
    base: 3,
    bonus: 0,
    total: 3,
  })
  // Agreed example: eight correct with one later voided is seven, or fourteen with the joker.
  const eight = [...Array(7).fill('correct'), 'void', 'incorrect', 'incorrect']
  expect(roundScore(eight, { joker: true, bonuses: true }).total).toBe(14)
})

test('Q92: reserve or change until the round’s first question, never for past rounds', () => {
  expect(canReserve(2, at({ round: 1, visible: 3 }))).toBe(true)
  expect(canReserve(1, at({ round: 1, visible: 0 }))).toBe(true)
  expect(canReserve(1, at({ round: 1, visible: 1 }))).toBe(false)
  expect(canReserve(0, at({ round: 1 }))).toBe(false)
  expect(canReserve(5, at())).toBe(false)
  expect(canReserve(3, at({ discarded: 3 }))).toBe(false)
})

test('Q92: a joker locks when its round starts and is otherwise applied to the final round', () => {
  expect(jokerRound(2, at({ round: 1, visible: 1 }))).toBeNull()
  expect(jokerRound(2, at({ round: 2, visible: 1 }))).toBe(2)
  expect(jokerRound(null, at({ round: 4, visible: 0 }))).toBeNull()
  expect(jokerRound(null, at({ round: 4, visible: 1 }))).toBe(4)
  // A reservation on a discarded round is returned.
  expect(jokerRound(3, at({ round: 3, visible: 2, discarded: 3 }))).toBeNull()
})

test('Q49/Q92: after an early finish, any unused joker removes every bonus', () => {
  const ended = at({ round: 2, visible: 5, scoredLast: 2 })
  expect(bonusesStand([1, 2], ended)).toBe(true)
  expect(bonusesStand([1, null], ended)).toBe(false)
  // The final planned round never started, so nobody got the automatic joker.
  expect(bonusesStand([1, 3], ended)).toBe(false)
  const discarded = at({ round: 2, visible: 5, scoredLast: 1, discarded: 2 })
  expect(bonusesStand([1, 2], discarded)).toBe(false)
  expect(bonusesStand([1, null], at({ round: 4, visible: 1 }))).toBe(true)
})
