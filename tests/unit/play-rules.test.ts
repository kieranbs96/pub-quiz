import { expect, test } from 'vitest'
import { apply, settle, type Game } from '../../src/play/rules'

const t0 = new Date('2026-12-21T20:00:00Z')
const at = (seconds: number) => new Date(t0.getTime() + seconds * 1000)
const game = (patch: Partial<Game> = {}): Game => ({
  status: 'playing',
  round: 0,
  counts: [3, 2],
  stage: 'intro',
  visible: 0,
  countdownEndsAt: null,
  lockAt: null,
  pausedAt: null,
  pausedRemainingMs: null,
  pauseReason: null,
  ...patch,
})
const present = { hostSeen: t0 }

test('the host releases one question at a time and never beyond the round', () => {
  let g = game()
  for (let i = 1; i <= 3; i++) {
    const next = apply(g, { action: 'present' }, t0)
    if ('error' in next) throw new Error(next.error)
    expect(next).toMatchObject({ stage: 'answering', visible: i })
    g = next
  }
  expect(apply(g, { action: 'present' }, t0)).toEqual({ error: 'end' })
})

test('closing starts a three-second server grace, then locks without any client', () => {
  const closed = apply(game({ stage: 'answering', visible: 2 }), { action: 'close' }, t0)
  expect(closed).toMatchObject({ stage: 'finalising', lockAt: at(3) })
  expect(settle(closed as Game, at(2.999), present).stage).toBe('finalising')
  expect(settle(closed as Game, at(3), { hostSeen: at(3) }).stage).toBe('locked')
  expect(apply(game({ stage: 'intro' }), { action: 'close' }, t0)).toEqual({ error: 'stage' })
})

test('a 30-second countdown can be extended or cancelled and finalises on expiry', () => {
  const open = game({ stage: 'answering', visible: 1 })
  const counting = apply(open, { action: 'countdown' }, t0) as Game
  expect(counting.countdownEndsAt).toEqual(at(30))
  expect(apply(counting, { action: 'countdown' }, t0)).toEqual({ error: 'stage' })
  expect((apply(counting, { action: 'extend' }, at(10)) as Game).countdownEndsAt).toEqual(at(60))
  expect((apply(counting, { action: 'cancel' }, at(10)) as Game).countdownEndsAt).toBeNull()
  const due = settle(counting, at(31), { hostSeen: at(31) })
  expect(due).toMatchObject({ stage: 'finalising', lockAt: at(33), countdownEndsAt: null })
  expect(settle(counting, at(40), { hostSeen: at(40) }).stage).toBe('locked')
})

test('host loss pauses after 60 seconds, freezes the countdown and resumes on return', () => {
  const counting = game({ stage: 'answering', visible: 1, countdownEndsAt: at(90) })
  const lost = settle(counting, at(75), { hostSeen: t0 })
  expect(lost).toMatchObject({ pausedAt: at(60), pausedRemainingMs: 30_000, pauseReason: 'host' })
  expect(settle(lost, at(500), { hostSeen: t0 }).stage).toBe('answering')
  const back = settle(lost, at(500), { hostSeen: at(500) })
  expect(back).toMatchObject({ pausedAt: null, pauseReason: null, countdownEndsAt: at(530) })
})

test('a countdown that expired before the host went missing still finalises', () => {
  const counting = game({ stage: 'answering', visible: 1, countdownEndsAt: at(20) })
  expect(settle(counting, at(100), { hostSeen: t0 })).toMatchObject({ stage: 'locked' })
})

test('pausing never interrupts finalisation', () => {
  const finalising = game({ stage: 'finalising', visible: 1, lockAt: at(3) })
  expect(apply(finalising, { action: 'pause' }, t0)).toEqual({ error: 'stage' })
  expect(settle(finalising, at(70), { hostSeen: at(-100) }).stage).toBe('locked')
})

test('manual pause blocks progress until resumed; host presence does not resume it', () => {
  const paused = apply(game({ stage: 'answering', visible: 1 }), { action: 'pause' }, t0) as Game
  expect(paused).toMatchObject({ pauseReason: 'manual', pausedRemainingMs: null })
  expect(apply(paused, { action: 'present' }, t0)).toEqual({ error: 'paused' })
  expect(settle(paused, at(5), { hostSeen: at(5) }).pausedAt).toEqual(t0)
  expect(apply(paused, { action: 'resume' }, at(5))).toMatchObject({ pausedAt: null })
})

test('next round moves on only after locking, and the last round finishes the game', () => {
  expect(apply(game({ stage: 'answering', visible: 1 }), { action: 'next' }, t0)).toEqual({
    error: 'stage',
  })
  const second = apply(game({ stage: 'locked', visible: 3 }), { action: 'next' }, t0)
  expect(second).toMatchObject({ round: 1, stage: 'intro', visible: 0 })
  const done = apply(game({ round: 1, stage: 'locked', visible: 2 }), { action: 'next' }, t0)
  expect(done).toMatchObject({ status: 'finished' })
  expect(apply(done as Game, { action: 'present' }, t0)).toEqual({ error: 'finished' })
})
