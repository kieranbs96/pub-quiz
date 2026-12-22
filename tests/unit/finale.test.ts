import { expect, test } from 'vitest'
import { finalPlaces, leaders, resolveTiebreak, withMovement } from '../../src/play/finale'

const score = (teamId: string, total: number, latest: number | null = null) => ({
  teamId,
  total,
  rounds:
    latest === null ? [] : [{ round: 1, base: latest, bonus: 0, total: latest, joker: false }],
})

test('joint leaders are every team on the top total; a clear leader has no tie', () => {
  expect(leaders([score('a', 9), score('b', 9), score('c', 4)])).toEqual(['a', 'b'])
  expect(leaders([score('a', 9), score('b', 8)])).toEqual(['a'])
  expect(leaders([])).toEqual([])
})

test('Q96/Q97: closest absolute distance wins, ties repeat among the closest, silence loses', () => {
  expect(resolveTiebreak(['a', 'b'], { a: 780, b: 750 }, 775)).toEqual({
    outcome: 'winner',
    winners: ['a'],
  })
  // Equally close (750 and 800 for 775) play again; the further team is out.
  expect(resolveTiebreak(['a', 'b', 'c'], { a: 750, b: 800, c: 900 }, 775)).toEqual({
    outcome: 'tie',
    contenders: ['a', 'b'],
  })
  expect(resolveTiebreak(['a', 'b'], { a: 10_000 }, 775)).toEqual({
    outcome: 'winner',
    winners: ['a'],
  })
  expect(resolveTiebreak(['a', 'b'], {}, 775)).toEqual({
    outcome: 'repeat',
    contenders: ['a', 'b'],
  })
})

test('Q98: tie-break winners take first; others keep shared ranks by total', () => {
  const scores = [score('a', 10), score('b', 10), score('c', 10), score('d', 8)]
  expect(finalPlaces(scores, ['b'])).toEqual([
    { teamId: 'b', rank: 1, total: 10 },
    { teamId: 'a', rank: 2, total: 10 },
    { teamId: 'c', rank: 2, total: 10 },
    { teamId: 'd', rank: 4, total: 8 },
  ])
  expect(finalPlaces(scores, ['a', 'b', 'c']).map((p) => p.rank)).toEqual([1, 1, 1, 4])
})

test('standings show how each team moved since the previous round', () => {
  const rows = withMovement([
    { teamId: 'a', rank: 1, total: 12, roundPoints: 8, joker: false },
    { teamId: 'b', rank: 2, total: 10, roundPoints: 2, joker: false },
    { teamId: 'c', rank: 3, total: 4, roundPoints: null, joker: false },
  ])
  // Before this round: b 8 (1st), a and c 4 (=2nd). c drops from =2 to 3.
  expect(rows.map((r) => [r.teamId, r.movement])).toEqual([
    ['a', 1],
    ['b', -1],
    ['c', -1],
  ])
})
