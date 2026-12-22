import { expect, test } from 'vitest'
import { mergeDrafts, nextDeadline, nextSeq, parseNumber, readDrafts } from '../../src/play/drafts'

test('sequence numbers always increase, even if the device clock goes backwards', () => {
  expect(nextSeq(0, 1_000)).toBe(1_000)
  expect(nextSeq(1_000, 900)).toBe(1_001)
  expect(nextSeq(1_000, 1_000)).toBe(1_001)
})

test('unsent drafts survive a reload only when newer than what the server holds', () => {
  const saved = [{ position: 0, value: 'server', seq: 10 }]
  const drafts = { 0: { value: 'older draft', seq: 9 }, 1: { value: 'unsent', seq: 11 } }
  expect(mergeDrafts(saved, drafts)).toEqual({
    0: { value: 'server', seq: 10, status: 'saved' },
    1: { value: 'unsent', seq: 11, status: 'pending' },
  })
})

test('corrupt or foreign storage is ignored rather than trusted', () => {
  expect(readDrafts('not json')).toEqual({})
  expect(
    readDrafts(
      JSON.stringify({ 0: { value: { evil: 1 }, seq: 2 }, 1: { value: 'ok', seq: 3 }, x: 1 }),
    ),
  ).toEqual({
    1: { value: 'ok', seq: 3 },
  })
  expect(readDrafts(null)).toEqual({})
})

test('numbers accept common British formats and reject everything else', () => {
  expect(parseNumber('1,345')).toBe(1345)
  expect(parseNumber(' -3.5 ')).toBe(-3.5)
  expect(parseNumber('')).toBeNull()
  expect(parseNumber('12abc')).toBeNaN()
  expect(parseNumber('1e999')).toBeNaN()
})

test('the next wake-up ignores deadlines that have already passed', () => {
  const now = '2026-12-21T20:00:00.000Z'
  expect(nextDeadline(now, ['2026-12-21T19:59:00.000Z', '2026-12-21T20:00:30.000Z', null])).toBe(
    '2026-12-21T20:00:30.000Z',
  )
  expect(nextDeadline(now, ['2026-12-21T19:59:00.000Z', now])).toBeUndefined()
  expect(nextDeadline(now, [])).toBeUndefined()
})
