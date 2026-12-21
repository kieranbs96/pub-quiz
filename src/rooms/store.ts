import 'server-only'
import { randomInt, randomUUID } from 'node:crypto'
import { and, count, desc, eq, ne, sql, type SQL } from 'drizzle-orm'
import { preparations } from '../questions/plan-schema'
import { planSchema } from '../questions/plan'
import { nameKey, randomIdentity, type TeamIdentity } from './identity'
import { inviteDigest, inviteToken } from './invite'
import { readPlay } from '../play/read'
import { games } from '../play/schema'
import { bump, liveRoom, reads, transact, type Tx } from './connection'
import { codeLeases, memberships, rooms, teams } from './schema'
import { maxDisplays, maxTeams, type LobbyState } from './view'

export type Locator = { code: string } | { inviteDigest: string }
export type Joining = { as: 'team'; team: TeamIdentity } | { as: 'display' }
export type Mutation =
  | { action: 'team'; team: TeamIdentity }
  | { action: 'ready'; ready: boolean }
  | { action: 'leave' }
  | { action: 'entry'; locked: boolean }
  | { action: 'remove'; teamId: string }
  | { action: 'close' }
type Failure = {
  error: 'missing' | 'forbidden' | 'taken' | 'removed' | 'locked' | 'full' | 'hosting'
}

const reserveAttempts = 8
const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

const where = (locator: Locator): SQL =>
  'code' in locator ? eq(rooms.code, locator.code) : eq(rooms.inviteDigest, locator.inviteDigest)

// A closed code cools down for 24 hours; an abandoned one is free 24 hours after it expires.
async function reserve(tx: Tx, roomId: string, next: () => string) {
  for (let attempt = 0; attempt < reserveAttempts; attempt++) {
    const code = next()
    const { rows } = await tx.execute(sql`
      insert into ${codeLeases} (code, room_id) values (${code}, ${roomId})
      on conflict (code) do update set room_id = excluded.room_id, reusable_at = null
      where (${codeLeases.reusableAt} is not null and ${codeLeases.reusableAt} <= now())
         or (${codeLeases.reusableAt} is null and not exists (
           select 1 from ${rooms} where ${rooms.id} = ${codeLeases.roomId}
             and ${rooms.lastActivityAt} > now() - interval '48 hours'))
      returning code`)
    if (rows.length) return code
  }
  return undefined
}

export async function createRoom(
  sessionId: string,
  team: TeamIdentity | null,
  next: () => string = randomCode,
) {
  return transact(async (tx): Promise<{ roomId: string; revision: number } | { error: string }> => {
    // Lock the preparation: concurrent requests serialise here and only one can consume it.
    const [prepared] = await tx
      .select({ snapshot: preparations.snapshot })
      .from(preparations)
      .where(eq(preparations.owner, sessionId))
      .for('update')
    if (!prepared) return { error: 'unprepared' }
    const plan = planSchema.parse(prepared.snapshot)
    const hosting = await tx
      .select({ id: rooms.id })
      .from(memberships)
      .innerJoin(rooms, eq(rooms.id, memberships.roomId))
      .where(and(eq(memberships.sessionId, sessionId), eq(memberships.role, 'host'), liveRoom))
    if (hosting.length) return { error: 'hosting' }
    const roomId = randomUUID()
    const code = await reserve(tx, roomId, next)
    if (!code) return { error: 'busy' }
    await tx.insert(rooms).values({
      id: roomId,
      code,
      inviteDigest: inviteDigest(inviteToken(roomId)),
      hostRole: plan.setup.role,
      pool: plan.setup.pool,
      plan,
    })
    let teamId: string | null = null
    if (plan.setup.role === 'playing') {
      const identity = team ?? randomIdentity()
      const [row] = await tx
        .insert(teams)
        .values({ roomId, ...identity, nameKey: nameKey(identity.name) })
        .returning({ id: teams.id })
      teamId = row!.id
    }
    await tx.insert(memberships).values({ roomId, sessionId, teamId, role: 'host' })
    // The plan now lives with the room; a new quiz needs a fresh preparation.
    await tx.delete(preparations).where(eq(preparations.owner, sessionId))
    return { roomId, revision: 1 }
  })
}

export async function lookup(locator: Locator) {
  const db = reads()
  const [room] = await db
    .select({ id: rooms.id, entry: rooms.entry })
    .from(rooms)
    .where(and(where(locator), liveRoom))
    .orderBy(desc(rooms.createdAt))
    .limit(1)
  if (!room) return null
  const [{ total }] = (await db
    .select({ total: count() })
    .from(teams)
    .where(eq(teams.roomId, room.id))) as [{ total: number }]
  return { entry: room.entry, full: total >= maxTeams }
}

async function addTeam(tx: Tx, roomId: string, sessionId: string, team: TeamIdentity) {
  const [{ total }] = (await tx
    .select({ total: count() })
    .from(teams)
    .where(eq(teams.roomId, roomId))) as [{ total: number }]
  if (total >= maxTeams) return { error: 'full' as const }
  const [row] = await tx
    .insert(teams)
    .values({ roomId, ...team, nameKey: nameKey(team.name) })
    .onConflictDoNothing()
    .returning({ id: teams.id })
  if (!row) return { error: 'taken' as const }
  // Once a quiz is running, new teams wait for the host's approval.
  const [running] = await tx
    .select({ id: games.id })
    .from(games)
    .where(and(eq(games.roomId, roomId), eq(games.status, 'playing')))
  const status = running ? ('pending' as const) : ('active' as const)
  await tx.insert(memberships).values({ roomId, sessionId, teamId: row.id, role: 'player', status })
  return undefined
}

export async function join(sessionId: string, locator: Locator, request: Joining) {
  return transact(
    async (tx): Promise<{ roomId: string; revision: number } | { existing: true } | Failure> => {
      // Lock the room row: admissions are serialised per room, so the cap cannot be raced.
      const [room] = await tx
        .select({ id: rooms.id, entry: rooms.entry })
        .from(rooms)
        .where(and(where(locator), liveRoom))
        .orderBy(desc(rooms.createdAt))
        .limit(1)
        .for('update')
      if (!room) return { error: 'missing' }
      const [mine] = await tx
        .select({ status: memberships.status })
        .from(memberships)
        .where(and(eq(memberships.roomId, room.id), eq(memberships.sessionId, sessionId)))
      if (mine) return mine.status === 'removed' ? { error: 'removed' } : { existing: true }
      if (room.entry === 'locked') return { error: 'locked' }
      // One device cannot host a live room and play in another.
      const hosting = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .innerJoin(rooms, eq(rooms.id, memberships.roomId))
        .where(and(eq(memberships.sessionId, sessionId), eq(memberships.role, 'host'), liveRoom))
      if (hosting.length) return { error: 'hosting' }
      if (request.as === 'display') {
        const [{ total }] = (await tx
          .select({ total: count() })
          .from(memberships)
          .where(
            and(
              eq(memberships.roomId, room.id),
              eq(memberships.role, 'display'),
              eq(memberships.status, 'active'),
              // A screen that has gone quiet no longer holds a place.
              sql`${memberships.seenAt} > now() - interval '45 seconds'`,
            ),
          )) as [{ total: number }]
        if (total >= maxDisplays) return { error: 'full' }
        await tx.insert(memberships).values({ roomId: room.id, sessionId, role: 'display' })
      } else {
        const failed = await addTeam(tx, room.id, sessionId, request.team)
        if (failed) return failed
      }
      return bump(tx, room.id)
    },
  )
}

const membership = {
  id: memberships.id,
  roomId: memberships.roomId,
  role: memberships.role,
  status: memberships.status,
  teamId: memberships.teamId,
}

export async function readLobby(sessionId: string, live = true) {
  const db = reads()
  const [mine] = await db
    .select({
      ...membership,
      now: sql<Date>`now()`.mapWith((value: string) => new Date(value)),
      room: {
        code: rooms.code,
        revision: rooms.revision,
        entry: rooms.entry,
        pool: rooms.pool,
        hostRole: rooms.hostRole,
        closed: sql<boolean>`not (${liveRoom})`,
        categories: sql<
          string[]
        >`array(select r->>'category' from jsonb_array_elements(${rooms.plan}->'setup'->'rounds') r)`,
      },
    })
    .from(memberships)
    .innerJoin(rooms, eq(rooms.id, memberships.roomId))
    .where(eq(memberships.sessionId, sessionId))
    .orderBy(desc(memberships.createdAt))
    .limit(1)
  if (!mine) return null
  const [roster, people] = await Promise.all([
    db
      .select({
        id: teams.id,
        name: teams.name,
        emoji: teams.emoji,
        colour: teams.colour,
        ready: teams.ready,
        seen: sql<Date>`coalesce(${memberships.seenAt}, 'epoch'::timestamptz)`.mapWith(
          (value: string) => new Date(value),
        ),
        host: sql<boolean>`coalesce(${memberships.role} = 'host', false)`,
      })
      .from(teams)
      .leftJoin(
        memberships,
        and(eq(memberships.teamId, teams.id), eq(memberships.status, 'active')),
      )
      .where(
        and(
          eq(teams.roomId, mine.roomId),
          // Unapproved late arrivals are listed for the host separately, not in the roster.
          sql`not exists (select 1 from ${memberships} p where p.team_id = ${teams.id} and p.status = 'pending')`,
        ),
      )
      .orderBy(teams.createdAt),
    db
      .select({ role: memberships.role, seen: memberships.seenAt })
      .from(memberships)
      .where(
        and(
          eq(memberships.roomId, mine.roomId),
          eq(memberships.status, 'active'),
          ne(memberships.role, 'player'),
        ),
      ),
  ])
  const hostSeen = people.find((p) => p.role === 'host')?.seen ?? new Date(0)
  // Settle the game in one snapshot with the host's heartbeat (see readPlay).
  const { play, advanced } = mine.room.closed
    ? { play: null, advanced: undefined }
    : await readPlay({
        roomId: mine.roomId,
        membershipId: mine.id,
        hostRole: mine.room.hostRole,
        role: mine.role,
        teamId: mine.teamId,
        active: mine.status === 'active',
      })
  // Presence is a heartbeat, not activity: throttle writes and never extend the room's life.
  await db
    .update(memberships)
    .set({ seenAt: sql`now()`, live })
    .where(
      and(
        eq(memberships.id, mine.id),
        sql`(${memberships.seenAt} < now() - interval '10 seconds' or ${memberships.live} <> ${live})`,
      ),
    )
  const state: LobbyState = {
    now: mine.now,
    room: { ...mine.room, hostSeen },
    teams: roster as LobbyState['teams'],
    displays: people.filter((p) => p.role === 'display').length,
    me: { role: mine.role, status: mine.status, teamId: mine.teamId },
    play,
  }
  return { roomId: mine.roomId, membershipId: mine.id, state, ...(advanced ? { advanced } : {}) }
}

// Lock the room before reading the membership, so a concurrent removal is always observed.
async function current(tx: Tx, sessionId: string) {
  const [latest] = await tx
    .select({ roomId: memberships.roomId })
    .from(memberships)
    .where(eq(memberships.sessionId, sessionId))
    .orderBy(desc(memberships.createdAt))
    .limit(1)
  if (!latest) return undefined
  const [room] = await tx
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.id, latest.roomId), liveRoom))
    .for('update')
  if (!room) return undefined
  const [mine] = await tx
    .select(membership)
    .from(memberships)
    .where(and(eq(memberships.roomId, room.id), eq(memberships.sessionId, sessionId)))
  return mine
}

async function hostChange(tx: Tx, roomId: string, ownTeam: string | null, mutation: Mutation) {
  if (mutation.action === 'entry') {
    await tx
      .update(rooms)
      .set({ entry: mutation.locked ? 'locked' : 'open' })
      .where(eq(rooms.id, roomId))
  } else if (mutation.action === 'remove') {
    if (mutation.teamId === ownTeam) return { error: 'forbidden' as const }
    await tx
      .update(memberships)
      .set({ status: 'removed' })
      .where(and(eq(memberships.roomId, roomId), eq(memberships.teamId, mutation.teamId)))
    const removed = await tx
      .delete(teams)
      .where(and(eq(teams.roomId, roomId), eq(teams.id, mutation.teamId)))
      .returning({ id: teams.id })
    if (!removed.length) return { error: 'missing' as const }
  } else if (mutation.action === 'close') {
    await tx
      .update(rooms)
      .set({ closedAt: sql`now()` })
      .where(eq(rooms.id, roomId))
    // Closing the room ends any running quiz with it.
    await tx
      .update(games)
      .set({ status: 'finished', endedAt: sql`now()` })
      .where(and(eq(games.roomId, roomId), eq(games.status, 'playing')))
    await tx
      .update(codeLeases)
      .set({ reusableAt: sql`now() + interval '24 hours'` })
      .where(eq(codeLeases.roomId, roomId))
  }
  return undefined
}

async function teamChange(tx: Tx, mine: { id: string; teamId: string }, mutation: Mutation) {
  if (mutation.action === 'leave') {
    await tx.delete(memberships).where(eq(memberships.id, mine.id))
    await tx.delete(teams).where(eq(teams.id, mine.teamId))
  } else if (mutation.action === 'ready') {
    await tx.update(teams).set({ ready: mutation.ready }).where(eq(teams.id, mine.teamId))
  } else if (mutation.action === 'team') {
    const renamed = await tx
      .update(teams)
      .set({ ...mutation.team, nameKey: nameKey(mutation.team.name) })
      .where(
        and(
          eq(teams.id, mine.teamId),
          sql`not exists (select 1 from ${teams} other where other.room_id = ${teams.roomId}
            and other.name_key = ${nameKey(mutation.team.name)} and other.id <> ${teams.id})`,
        ),
      )
      .returning({ id: teams.id })
    if (!renamed.length) return { error: 'taken' as const }
  }
  return undefined
}

const hostActions = new Set(['entry', 'remove', 'close'])

export async function change(sessionId: string, mutation: Mutation) {
  return transact(async (tx): Promise<{ roomId: string; revision: number } | Failure> => {
    const mine = await current(tx, sessionId)
    if (!mine) return { error: 'missing' }
    // A late arrival still waiting for approval may withdraw.
    if (mine.status === 'pending' && mutation.action === 'leave' && mine.teamId) {
      await tx.delete(memberships).where(eq(memberships.id, mine.id))
      await tx.delete(teams).where(eq(teams.id, mine.teamId))
      return bump(tx, mine.roomId)
    }
    if (mine.status !== 'active')
      return { error: mine.status === 'pending' ? 'forbidden' : 'removed' }
    if (mine.role === 'display' && mutation.action === 'leave') {
      await tx.delete(memberships).where(eq(memberships.id, mine.id))
      return bump(tx, mine.roomId)
    }
    const failed = hostActions.has(mutation.action)
      ? mine.role === 'host'
        ? await hostChange(tx, mine.roomId, mine.teamId, mutation)
        : { error: 'forbidden' as const }
      : mine.teamId && !(mine.role === 'host' && mutation.action === 'leave')
        ? await teamChange(tx, { id: mine.id, teamId: mine.teamId }, mutation)
        : { error: 'forbidden' as const }
    return failed ?? bump(tx, mine.roomId)
  })
}

// The session's latest membership decides its current room everywhere, as readLobby does.
// Only an active member of a live room gets realtime credentials or may react.
export async function currentMember(sessionId: string) {
  const [mine] = await reads()
    .select({
      id: memberships.id,
      roomId: memberships.roomId,
      teamId: memberships.teamId,
      status: memberships.status,
      live: sql<boolean>`${liveRoom}`,
    })
    .from(memberships)
    .innerJoin(rooms, eq(rooms.id, memberships.roomId))
    .where(eq(memberships.sessionId, sessionId))
    .orderBy(desc(memberships.createdAt))
    .limit(1)
  return mine?.status === 'active' && mine.live ? mine : undefined
}

export async function react(sessionId: string) {
  const db = reads()
  const mine = await currentMember(sessionId)
  if (!mine?.teamId) return { error: 'forbidden' as const }
  const sent = await db
    .update(memberships)
    .set({ reactedAt: sql`now()` })
    .where(
      and(
        eq(memberships.id, mine.id),
        sql`(${memberships.reactedAt} is null or ${memberships.reactedAt} < now() - interval '1.5 seconds')`,
      ),
    )
    .returning({ id: memberships.id })
  return sent.length ? { roomId: mine.roomId, teamId: mine.teamId } : { error: 'slow' as const }
}
