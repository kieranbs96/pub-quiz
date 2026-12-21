import { randomBytes } from 'node:crypto'
import { inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { assertDevelopment } from '../../src/access/development'
import { sessions } from '../../src/access/schema'
import { database } from '../../src/database'
import { preparations } from '../../src/questions/plan-schema'
import { preset } from '../../src/questions/setup'
import type { Plan } from '../../src/questions/plan'
import { randomIdentity } from '../../src/rooms/identity'
import { inviteDigest, inviteToken } from '../../src/rooms/invite'
import { codeLeases, rooms } from '../../src/rooms/schema'
import { change, createRoom, join, lookup, react, readLobby } from '../../src/rooms/store'

// Real PostgreSQL on the approved development branch only. Synthetic sessions, cleaned up after.
assertDevelopment(process.env)
const db = database()
const created: string[] = []
const roomsMade: string[] = []
const plan: Plan = { setup: preset('rehearsal'), rows: [[], []], exposed: [], history: [] }

async function guest() {
  const [row] = await db
    .insert(sessions)
    .values({ digest: randomBytes(32).toString('hex'), expiresAt: sql`now() + interval '1 hour'` })
    .returning({ id: sessions.id })
  created.push(row!.id)
  return row!.id
}
async function prepare(session: string, playing = true) {
  const setup = { ...plan.setup, role: playing ? ('playing' as const) : ('quizmaster' as const) }
  await db.insert(preparations).values({ owner: session, snapshot: { ...plan, setup } })
}
async function host(playing = true) {
  const session = await guest()
  await prepare(session, playing)
  const result = await createRoom(session, playing ? randomIdentity() : null)
  if ('error' in result) throw new Error(result.error)
  roomsMade.push(result.roomId)
  const [room] = await db
    .select()
    .from(rooms)
    .where(sql`${rooms.id} = ${result.roomId}`)
  return { session, roomId: result.roomId, code: room!.code }
}
const team = (name: string) => ({ as: 'team' as const, team: { ...randomIdentity(), name } })

beforeAll(() => {
  if (!process.env.ROOM_INVITE_SECRET) throw new Error('Missing ROOM_INVITE_SECRET')
})
afterAll(async () => {
  if (roomsMade.length) {
    await db.delete(codeLeases).where(inArray(codeLeases.roomId, roomsMade))
    await db.delete(rooms).where(inArray(rooms.id, roomsMade))
  }
  if (created.length) await db.delete(sessions).where(inArray(sessions.id, created))
})

test('creates a room with a six-digit code, an invitation and a playing host team', async () => {
  const { session, code, roomId } = await host()
  expect(code).toMatch(/^\d{6}$/)
  expect(await lookup({ code })).toMatchObject({ entry: 'open', full: false })
  expect(await lookup({ inviteDigest: inviteDigest(inviteToken(roomId)) })).toMatchObject({
    entry: 'open',
  })
  const lobby = await readLobby(session)
  expect(lobby?.state.me).toMatchObject({ role: 'host', status: 'active' })
  expect(lobby?.state.teams).toHaveLength(1)
  expect(JSON.stringify(lobby)).not.toContain('"rows"')
  await prepare(session)
  expect(await createRoom(session, null)).toEqual({ error: 'hosting' })
})

test('racing joins never exceed 20 teams, including the playing host', async () => {
  const { code, roomId } = await host()
  const players = await Promise.all(Array.from({ length: 24 }, guest))
  const results = await Promise.all(players.map((p, i) => join(p, { code }, team(`Racer ${i}`))))
  expect(results.filter((r) => 'revision' in r)).toHaveLength(19)
  expect(results.filter((r) => 'error' in r && r.error === 'full')).toHaveLength(5)
  const [{ teams }] = (
    await db.execute<{ teams: number }>(
      sql`select count(*)::int as teams from teams where room_id = ${roomId}`,
    )
  ).rows as [{ teams: number }]
  expect(teams).toBe(20)
  expect(await lookup({ code })).toMatchObject({ full: true })
})

test('names are unique per room; rejoining returns the same membership', async () => {
  const { code } = await host(false)
  const [a, b] = [await guest(), await guest()]
  const first = await join(a, { code }, team('The Owls'))
  expect(first).toHaveProperty('revision')
  expect(await join(b, { code }, team('the  OWLS'))).toEqual({ error: 'taken' })
  expect(await join(a, { code }, team('Other'))).toMatchObject({ existing: true })
  const lobby = await readLobby(a)
  expect(lobby?.state.teams.map((t) => t.name)).toEqual(['The Owls'])
})

test('displays need no team, are capped and cannot change anything', async () => {
  const { code } = await host()
  const screens = await Promise.all(Array.from({ length: 4 }, guest))
  const results = []
  for (const s of screens) results.push(await join(s, { code }, { as: 'display' }))
  expect(results.filter((r) => 'revision' in r)).toHaveLength(3)
  expect(results[3]).toEqual({ error: 'full' })
  expect(await change(screens[0]!, { action: 'ready', ready: true })).toEqual({
    error: 'forbidden',
  })
  expect(await react(screens[0]!)).toEqual({ error: 'forbidden' })
})

test('host can lock entry, remove a team and close; old invitations die with the room', async () => {
  const { session, code, roomId } = await host()
  const [player, late] = [await guest(), await guest()]
  await join(player, { code }, team('Removable'))
  expect(await change(player, { action: 'entry', locked: true })).toEqual({ error: 'forbidden' })
  expect(await change(session, { action: 'entry', locked: true })).toHaveProperty('revision')
  expect(await join(late, { code }, team('Too late'))).toEqual({ error: 'locked' })
  const victim = (await readLobby(player))!.state.me.teamId!
  expect(await change(session, { action: 'remove', teamId: victim })).toHaveProperty('revision')
  expect((await readLobby(player))!.state.me.status).toBe('removed')
  expect(await change(session, { action: 'entry', locked: false })).toHaveProperty('revision')
  expect(await join(player, { code }, team('Back again'))).toEqual({ error: 'removed' })
  expect(await change(session, { action: 'close' })).toHaveProperty('revision')
  expect(await lookup({ code })).toBeNull()
  const invite = { inviteDigest: inviteDigest(inviteToken(roomId)) }
  expect(await lookup(invite)).toBeNull()
  expect(await join(late, invite, team('Ghost'))).toEqual({ error: 'missing' })
})

test('a code returns only after its cooldown and never revives the old invitation', async () => {
  const first = await host()
  await change(first.session, { action: 'close' })
  const second = await guest()
  await prepare(second, false)
  // Still cooling down: a different code must be chosen.
  const blocked = await createRoom(second, null, () => first.code)
  expect(blocked).toEqual({ error: 'busy' })
  await db.execute(
    sql`update code_leases set reusable_at = now() - interval '1 second' where code = ${first.code}`,
  )
  const reused = await createRoom(second, null, () => first.code)
  if ('error' in reused) throw new Error(reused.error)
  roomsMade.push(reused.roomId)
  expect(await lookup({ code: first.code })).toMatchObject({ entry: 'open' })
  expect(await lookup({ inviteDigest: inviteDigest(inviteToken(first.roomId)) })).toBeNull()
})

test('team edits, readiness, reactions and leaving update the room revision', async () => {
  const { code, session } = await host()
  const player = await guest()
  const joined = await join(player, { code }, team('Editors'))
  if (!('revision' in joined)) throw new Error('join failed')
  const renamed = await change(player, {
    action: 'team',
    team: { ...randomIdentity(), name: 'Renamed' },
  })
  expect(renamed).toMatchObject({ revision: joined.revision + 1 })
  expect(await change(player, { action: 'ready', ready: true })).toHaveProperty('revision')
  expect((await readLobby(session))!.state.teams.find((t) => t.name === 'Renamed')?.ready).toBe(
    true,
  )
  expect(await react(player)).toHaveProperty('teamId')
  expect(await react(player)).toEqual({ error: 'slow' })
  expect(await change(session, { action: 'leave' })).toEqual({ error: 'forbidden' })
  expect(await change(player, { action: 'leave' })).toHaveProperty('revision')
  expect((await readLobby(session))!.state.teams).toHaveLength(1)
})

test('a removal racing the player’s leave or ready never readmits the removed device', async () => {
  const actions = [{ action: 'leave' as const }, { action: 'ready' as const, ready: true }]
  for (const action of [...actions, ...actions]) {
    const { session, code } = await host()
    const player = await guest()
    await join(player, { code }, team('Racer'))
    const teamId = (await readLobby(player))!.state.me.teamId!
    const [removed] = await Promise.all([
      change(session, { action: 'remove', teamId }),
      change(player, action),
    ])
    const rejoin = await join(player, { code }, team('Back'))
    if ('revision' in removed) expect(rejoin).toEqual({ error: 'removed' })
    else expect([action.action, removed]).toEqual(['leave', { error: 'missing' }])
  }
})

test('one preparation opens at most one room, even when requests race', async () => {
  const session = await guest()
  await prepare(session)
  const results = await Promise.all([createRoom(session, null), createRoom(session, null)])
  const made = results.filter((r) => 'roomId' in r)
  for (const r of made) if ('roomId' in r) roomsMade.push(r.roomId)
  expect(made).toHaveLength(1)
  expect(results.find((r) => 'error' in r)).toMatchObject({
    error: expect.stringMatching(/unprepared|hosting/),
  })
})

test('display places free up when a screen leaves or goes quiet; a host cannot join elsewhere', async () => {
  const { session, code } = await host()
  const screens = await Promise.all(Array.from({ length: 4 }, guest))
  for (const s of screens.slice(0, 3)) await join(s, { code }, { as: 'display' })
  expect(await join(screens[3]!, { code }, { as: 'display' })).toEqual({ error: 'full' })
  expect(await change(screens[0]!, { action: 'leave' })).toHaveProperty('revision')
  expect(await join(screens[3]!, { code }, { as: 'display' })).toHaveProperty('revision')
  await db.execute(
    sql`update memberships set seen_at = now() - interval '2 minutes' where session_id = ${screens[1]!}`,
  )
  expect(await join(screens[0]!, { code }, { as: 'display' })).toHaveProperty('revision')
  const other = await host()
  expect(await join(session, { code: other.code }, team('Moonlighting'))).toEqual({
    error: 'hosting',
  })
})
