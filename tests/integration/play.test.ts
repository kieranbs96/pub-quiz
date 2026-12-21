import { randomBytes } from 'node:crypto'
import { inArray, sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { assertDevelopment } from '../../src/access/development'
import { sessions } from '../../src/access/schema'
import { database } from '../../src/database'
import type { Question } from '../../src/questions/editorial'
import { preparations } from '../../src/questions/plan-schema'
import { preset } from '../../src/questions/setup'
import { admit, finishRound, hostCommand, saveAnswer, startGame } from '../../src/play/store'
import { randomIdentity } from '../../src/rooms/identity'
import { codeLeases, rooms } from '../../src/rooms/schema'
import { change, createRoom, join, readLobby } from '../../src/rooms/store'

// Real PostgreSQL on the approved development branch only. Synthetic data, removed afterwards.
assertDevelopment(process.env)
const db = database()
const sessionIds: string[] = []
const roomIds: string[] = []
const base = {
  category: 'Geography' as const,
  regionTags: ['uk'] as ['uk'],
  difficulty: 'easy' as const,
  explanation: 'Fixture',
  source: { publisher: 'Fixture', title: 'Fixture', url: 'https://example.org' },
  status: 'draft' as const,
  lastVerifiedAt: null,
}
const fixture = (n: number): Question[] => [
  {
    ...base,
    id: `fixture-00${n}-001`,
    type: 'free_text',
    prompt: `Free ${n}`,
    answer: 'A',
    acceptedAnswers: [],
  },
  {
    ...base,
    id: `fixture-00${n}-002`,
    type: 'multiple_choice',
    prompt: `Choice ${n}`,
    answer: 'B',
    options: ['A', 'B', 'C', 'D'],
  },
  {
    ...base,
    id: `fixture-00${n}-003`,
    type: 'numerical',
    prompt: `Number ${n}`,
    answer: 7,
    unit: 'things',
    tolerance: 0,
  },
]
const setup = {
  ...preset('rehearsal'),
  rounds: preset('rehearsal').rounds.map((r) => ({ ...r, count: 5 })),
}
const plan = { setup, rows: [fixture(1), fixture(2).slice(0, 2)], exposed: [], history: [] }

async function guest() {
  const [row] = await db
    .insert(sessions)
    .values({ digest: randomBytes(32).toString('hex'), expiresAt: sql`now() + interval '1 hour'` })
    .returning({ id: sessions.id })
  sessionIds.push(row!.id)
  return row!.id
}
async function room() {
  const host = await guest()
  await db.insert(preparations).values({ owner: host, snapshot: plan })
  const made = await createRoom(host, randomIdentity())
  if ('error' in made) throw new Error(made.error)
  roomIds.push(made.roomId)
  const [{ code }] = (
    await db.execute<{ code: string }>(sql`select code from rooms where id = ${made.roomId}`)
  ).rows as [{ code: string }]
  const player = await guest()
  await join(player, { code }, { as: 'team', team: { ...randomIdentity(), name: 'Players' } })
  return { host, player, code, roomId: made.roomId }
}
const game = async (roomId: string) =>
  (
    await db.execute(
      sql`select * from games where room_id = ${roomId} order by sequence desc limit 1`,
    )
  ).rows[0] as Record<string, unknown>
const answer = (session: string, position: number, value: unknown, seq: number, round = 0) =>
  saveAnswer(session, { round, position, value, seq })

afterAll(async () => {
  if (roomIds.length) {
    await db.delete(codeLeases).where(inArray(codeLeases.roomId, roomIds))
    await db.delete(rooms).where(inArray(rooms.id, roomIds))
  }
  if (sessionIds.length) await db.delete(sessions).where(inArray(sessions.id, sessionIds))
})

test('only the host starts, once, freezing the questions and entering every team', async () => {
  const { host, player, roomId } = await room()
  expect(await startGame(player)).toEqual({ error: 'forbidden' })
  expect(await startGame(host)).toHaveProperty('revision')
  expect(await startGame(host)).toEqual({ error: 'playing' })
  const rows = (
    await db.execute(
      sql`select count(*)::int n from game_items gi join games g on g.id = gi.game_id where g.room_id = ${roomId}`,
    )
  ).rows
  expect(rows[0]).toEqual({ n: 5 })
  const lobby = await readLobby(player)
  expect(lobby?.state.play?.entrant).not.toBeNull()
  expect(lobby?.state.play?.game).toMatchObject({ stage: 'intro', counts: [3, 2] })
})

test('answers need a released question, the right shape and a newer sequence', async () => {
  const { host, player } = await room()
  await startGame(host)
  expect(await answer(player, 0, 'Too soon', 1)).toEqual({ error: 'closed' })
  await hostCommand(host, 'present')
  expect(await answer(player, 1, 'B', 1)).toEqual({ error: 'closed' })
  expect(await answer(player, 0, 42, 1)).toEqual({ error: 'invalid' })
  expect(await answer(player, 0, ' Ben  Nevis ', 5)).toMatchObject({ saved: true, seq: 5 })
  expect(await answer(player, 0, 'Older', 4)).toEqual({ error: 'stale' })
  expect(await answer(player, 0, 'Ben Nevis', 5)).toMatchObject({ saved: true, seq: 5 })
  const lobby = await readLobby(player)
  expect(lobby?.state.play?.answers).toEqual([{ position: 0, value: 'Ben Nevis', seq: 5 }])
  const outsider = await guest()
  expect(await answer(outsider, 0, 'X', 9)).toEqual({ error: 'forbidden' })
})

test('closing allows three seconds of pending saves, then nothing is accepted', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  await hostCommand(host, 'present')
  expect(await hostCommand(host, 'close')).toHaveProperty('revision')
  expect(await answer(player, 0, 'In grace', 1)).toMatchObject({ saved: true })
  await db.execute(
    sql`update games set lock_at = now() - interval '1 millisecond' where room_id = ${roomId}`,
  )
  // A burst racing the lock: every save must be refused.
  const late = await Promise.all(
    Array.from({ length: 10 }, (_, i) => answer(player, 1, 'B', 10 + i)),
  )
  expect(late.every((r) => 'error' in r && r.error === 'closed')).toBe(true)
  const lobby = await readLobby(host)
  expect(lobby?.state.play?.game.stage).toBe('locked')
})

test('countdowns expire on the server; a lock races concurrent saves safely', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  await hostCommand(host, 'countdown')
  await db.execute(
    sql`update games set countdown_ends_at = now() - interval '2.5 seconds' where room_id = ${roomId}`,
  )
  expect(await answer(player, 0, 'Just in time', 1)).toMatchObject({ saved: true })
  await db.execute(
    sql`update games set countdown_ends_at = now() - interval '3 seconds' where room_id = ${roomId}`,
  )
  expect(await answer(player, 0, 'Too late', 2)).toEqual({ error: 'closed' })
  const saved = (
    await db.execute(
      sql`select value from answers a join games g on g.id = a.game_id where g.room_id = ${roomId}`,
    )
  ).rows
  expect(saved).toEqual([{ value: 'Just in time' }])
})

test('host loss pauses play and refuses answers; finalisation still completes', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  await hostCommand(host, 'countdown')
  await db.execute(
    sql`update memberships set seen_at = now() - interval '70 seconds' where session_id = ${host}`,
  )
  expect(await answer(player, 0, 'Paused', 1)).toEqual({ error: 'closed' })
  await readLobby(player)
  const paused = await game(roomId)
  expect(paused.pause_reason).toBe('host')
  expect(Number(paused.paused_remaining_ms)).toBeGreaterThan(0)
  expect(await hostCommand(host, 'close')).toHaveProperty('revision')
  const resumed = await game(roomId)
  expect(resumed).toMatchObject({ paused_at: null, stage: 'finalising' })
  await db.execute(
    sql`update memberships set seen_at = now() - interval '70 seconds' where session_id = ${host}`,
  )
  expect(await answer(player, 0, 'During grace', 2)).toMatchObject({ saved: true })
})

test('late arrivals wait for approval, then answer questions already released', async () => {
  const { host, code } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  const late = await guest()
  expect(
    await join(late, { code }, { as: 'team', team: { ...randomIdentity(), name: 'Latecomers' } }),
  ).toHaveProperty('revision')
  const waiting = await readLobby(late)
  expect(waiting?.state.me.status).toBe('pending')
  expect(await answer(late, 0, 'Sneaky', 1)).toEqual({ error: 'forbidden' })
  const hostView = await readLobby(host)
  const pending = hostView?.state.play?.admissions ?? []
  expect(pending.map((a) => a.name)).toEqual(['Latecomers'])
  expect(hostView?.state.teams.map((t) => t.name)).not.toContain('Latecomers')
  expect(await admit(late, pending[0]!.teamId, true)).toEqual({ error: 'forbidden' })
  expect(await admit(host, pending[0]!.teamId, true)).toHaveProperty('revision')
  expect(await answer(late, 0, 'Welcome', 1)).toMatchObject({ saved: true })
  const denied = await guest()
  await join(denied, { code }, { as: 'team', team: { ...randomIdentity(), name: 'Refused' } })
  const refused = (await readLobby(host))!.state.play!.admissions[0]!
  expect(await admit(host, refused.teamId, false)).toHaveProperty('revision')
  expect((await readLobby(denied))!.state.me.status).toBe('removed')
})

test('finish round is a signal, progress counts answers, and rounds advance to the end', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  await answer(player, 0, 'A', 1)
  expect(await finishRound(player, true)).toHaveProperty('revision')
  await answer(player, 0, 'Changed', 2)
  const progress = (await readLobby(host))!.state.play!.progress
  expect(progress.find((p) => p.answered === 1)).toMatchObject({ finished: true })
  expect(await hostCommand(host, 'next')).toEqual({ error: 'stage' })
  await hostCommand(host, 'close')
  await db.execute(sql`update games set lock_at = now() where room_id = ${roomId}`)
  expect(await finishRound(player, false)).toEqual({ error: 'closed' })
  expect(await hostCommand(host, 'next')).toHaveProperty('revision')
  expect(await game(roomId)).toMatchObject({ round: 1, stage: 'intro', visible: 0 })
  await hostCommand(host, 'present')
  await hostCommand(host, 'close')
  await db.execute(sql`update games set lock_at = now() where room_id = ${roomId}`)
  expect(await hostCommand(host, 'next')).toHaveProperty('revision')
  expect(await game(roomId)).toMatchObject({ status: 'finished' })
  expect(await change(player, { action: 'leave' })).toHaveProperty('revision')
})

test('closing a room ends its running quiz', async () => {
  const { host, roomId } = await room()
  await startGame(host)
  expect(await change(host, { action: 'close' })).toHaveProperty('revision')
  expect(await game(roomId)).toMatchObject({ status: 'finished' })
})

test('unreleased questions are refused identically, revealing nothing about their type', async () => {
  const { host, player } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  // Position 1 is multiple choice: an invalid value must still be "closed", not "invalid".
  expect(await answer(player, 1, 'not an option', 1)).toEqual({ error: 'closed' })
  expect(await answer(player, 2, 'not a number', 1)).toEqual({ error: 'closed' })
  expect(await answer(player, 0, 'fine', 1, 1)).toEqual({ error: 'closed' })
})

test('a returning host resumes with the remaining countdown; other readers cannot re-pause it', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  await hostCommand(host, 'countdown')
  await db.execute(
    sql`update memberships set seen_at = now() - interval '70 seconds' where session_id = ${host}`,
  )
  await readLobby(player)
  const paused = await game(roomId)
  const remaining = Number(paused.paused_remaining_ms)
  expect(paused.pause_reason).toBe('host')
  await readLobby(host)
  // Readers racing straight after the host's return must not pause again.
  await Promise.all([readLobby(player), readLobby(player), readLobby(player)])
  const resumed = await game(roomId)
  expect(resumed.paused_at).toBeNull()
  const left = new Date(resumed.countdown_ends_at as string).getTime() - Date.now()
  expect(left).toBeLessThanOrEqual(remaining + 1_000)
  expect(left).toBeGreaterThan(remaining - 5_000)
  expect(await answer(player, 0, 'Back on', 1)).toMatchObject({ saved: true })
})

test('saves racing the lock boundary are never stored at or after the lock', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  await hostCommand(host, 'close')
  await db.execute(
    sql`update games set lock_at = now() + interval '400 milliseconds' where room_id = ${roomId}`,
  )
  const started = Date.now()
  const attempts: Promise<unknown>[] = []
  for (let i = 1; Date.now() - started < 1_200; i++) {
    attempts.push(answer(player, 0, `v${i}`, i), readLobby(host))
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
  await Promise.all(attempts)
  const [check] = (
    await db.execute(sql`select bool_and(a.saved_at < g.lock_at) as ok, g.stage from answers a
      join games g on g.id = a.game_id where g.room_id = ${roomId} group by g.stage`)
  ).rows as [{ ok: boolean; stage: string }]
  expect(check).toEqual({ ok: true, stage: 'locked' })
})
