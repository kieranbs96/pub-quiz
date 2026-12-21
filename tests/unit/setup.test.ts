import { expect, test } from 'vitest'
import { preset, setupSchema, shuffleCategories } from '../../src/questions/setup'

test('Classic uses only verified questions, five themed rounds and a competing host', () => {
  const config = preset('classic')
  expect(config).toMatchObject({
    pool: 'verified',
    role: 'playing',
    joker: true,
    mix: 'classic',
    leaderboard: 'round',
  })
  expect(new Set(config.rounds.map((r) => r.category)).size).toBe(5)
  expect(config.rounds.map((r) => r.count)).toEqual([10, 10, 10, 10, 10])
  expect(preset('short').rounds.map((r) => r.count)).toEqual([5, 5, 5])
  expect(preset('full').rounds).toHaveLength(8)
})

test('rehearsal is explicitly separate with two rounds; shuffling respects locks', () => {
  const config = preset('rehearsal')
  expect(config.pool).toBe('draft')
  expect(config.rounds.map((r) => r.category)).toEqual(['General Knowledge', 'Geography'])
  const locked = config.rounds.map((r, i) => ({ ...r, locked: i === 0 }))
  const shuffled = shuffleCategories(locked)
  expect(shuffled[0]).toEqual(locked[0])
  expect(shuffled[1]?.category).not.toBe(locked[0]?.category)
  expect(config.rounds[0]?.locked).toBe(false)
})

test('rejects tampered configuration before selection', () => {
  const config = preset('classic')
  for (const patch of [
    { role: 'admin' },
    { rounds: [] },
    { rounds: Array(11).fill(config.rounds[0]) },
    { rounds: [{ ...config.rounds[0], count: 16 }] },
    { pool: 'any' },
    { answer: 'secret' },
  ]) {
    expect(setupSchema.safeParse({ ...config, ...patch }).success).toBe(false)
  }
})
