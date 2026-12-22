import 'server-only'
import { and, desc, eq, sql } from 'drizzle-orm'
import { planSchema } from '../questions/plan'
import type { Question } from '../questions/editorial'
import { bump, liveRoom, reads, transact, type Tx } from '../rooms/connection'
import { memberships, rooms, teams } from '../rooms/schema'
import { normaliseAnswer } from './answers'
import { apply, settle, type Game, type HostCommand } from './rules'
import { enterFinale } from './finale-store'
import { openBallots, settleRound } from './marking-store'
import { answers, entrants, gameItems, games } from './schema'

type Change = { roomId: string; revision: number }
type Failure = {
  // pending: an uncertain answer or ballot is unresolved, so round results cannot be shown.
  error:
    | 'forbidden'
    | 'missing'
    | 'playing'
    | 'empty'
    | 'closed'
    | 'stage'
    | 'paused'
    | 'end'
    | 'finished'
    | 'pending'
    | 'outdated'
}
type GameRow = typeof games.$inferSelect

export function toGame(row: GameRow): Game {
  return {
    status: row.status,
    round: row.round,
    counts: row.counts,
    stage: row.stage,
    visible: row.visible,
    countdownEndsAt: row.countdownEndsAt,
    lockAt: row.lockAt,
    pausedAt: row.pausedAt,
    pausedRemainingMs: row.pausedRemainingMs,
    pauseReason: row.pauseReason,
    revealed: row.revealed,
    scoredLast: row.scoredLast,
    discarded: row.discarded,
  }
}

const fields = (game: Game) => ({
  status: game.status,
  round: game.round,
  stage: game.stage,
  visible: game.visible,
  countdownEndsAt: game.countdownEndsAt,
  lockAt: game.lockAt,
  pausedAt: game.pausedAt,
  pausedRemainingMs: game.pausedRemainingMs,
  pauseReason: game.pauseReason,
  revealed: game.revealed,
  scoredLast: game.scoredLast,
  discarded: game.discarded,
  ...(game.status === 'finished' ? { endedAt: sql`now()` } : {}),
})

export const changed = (a: Game, b: Game) => JSON.stringify(a) !== JSON.stringify(b)

// The session's membership in its current (latest, live) room, with the room row locked.
async function locked(tx: Tx, sessionId: string) {
  const [latest] = await tx
    .select({ roomId: memberships.roomId })
    .from(memberships)
    .where(eq(memberships.sessionId, sessionId))
    .orderBy(desc(memberships.createdAt))
    .limit(1)
  if (!latest) return undefined
  const [room] = await tx
    .select({ id: rooms.id, plan: rooms.plan, revision: rooms.revision })
    .from(rooms)
    .where(and(eq(rooms.id, latest.roomId), liveRoom))
    .for('update')
  if (!room) return undefined
  const [mine] = await tx
    .select({ role: memberships.role, status: memberships.status, teamId: memberships.teamId })
    .from(memberships)
    .where(and(eq(memberships.roomId, room.id), eq(memberships.sessionId, sessionId)))
  return mine ? { room, mine } : undefined
}

async function liveGame(tx: Tx, roomId: string) {
  const [row] = await tx
    .select()
    .from(games)
    .where(and(eq(games.roomId, roomId), eq(games.status, 'playing')))
    .for('update')
  return row
}

export async function startGame(sessionId: string) {
  return transact(async (tx): Promise<Change | Failure> => {
    const context = await locked(tx, sessionId)
    if (!context) return { error: 'missing' }
    if (context.mine.role !== 'host' || context.mine.status !== 'active')
      return { error: 'forbidden' }
    const { room } = context
    if (await liveGame(tx, room.id)) return { error: 'playing' }
    const plan = planSchema.parse(room.plan)
    const roster = await tx
      .select({ id: teams.id })
      .from(teams)
      .where(
        and(
          eq(teams.roomId, room.id),
          sql`not exists (select 1 from ${memberships} p where p.team_id = ${teams.id} and p.status = 'pending')`,
        ),
      )
    if (!roster.length) return { error: 'empty' }
    const [{ next }] = (
      await tx.execute<{ next: number }>(
        sql`select coalesce(max(sequence), 0)::int + 1 as next from ${games} where room_id = ${room.id}`,
      )
    ).rows as [{ next: number }]
    const [game] = await tx
      .insert(games)
      .values({
        roomId: room.id,
        sequence: next,
        settings: plan.setup,
        counts: plan.rows.map((row) => row.length),
        scoredLast: plan.rows.length - 1,
      })
      .returning({ id: games.id })
    const items = plan.rows.flatMap((row, round) =>
      row.map((payload, position) => ({
        gameId: game!.id,
        round,
        position,
        questionId: payload.id,
        payload,
      })),
    )
    if (items.length) await tx.insert(gameItems).values(items)
    await tx.insert(entrants).values(roster.map((team) => ({ gameId: game!.id, teamId: team.id })))
    return bump(tx, room.id)
  })
}

export async function hostCommand(
  sessionId: string,
  action: HostCommand,
  options: { discard?: boolean; expect?: number } = {},
) {
  return transact(async (tx): Promise<Change | Failure> => {
    const context = await locked(tx, sessionId)
    if (!context) return { error: 'missing' }
    if (context.mine.role !== 'host' || context.mine.status !== 'active')
      return { error: 'forbidden' }
    const row = await liveGame(tx, context.room.id)
    if (!row) return { error: 'missing' }
    // A command made against an older game state (double-click, duplicate delivery) is refused.
    if (options.expect !== undefined && options.expect !== row.version) return { error: 'outdated' }
    const [{ now, hostSeen }] = (
      await tx.execute<{ now: string; hostSeen: string }>(sql`
        select now() as now, coalesce(max(seen_at), 'epoch') as "hostSeen" from ${memberships}
        where room_id = ${context.room.id} and role = 'host' and status = 'active'`)
    ).rows as [{ now: string; hostSeen: string }]
    const at = new Date(now)
    // Record a host-loss pause from before this request, then the host's return, then the command.
    const settled = settle(settle(toGame(row), at, { hostSeen: new Date(hostSeen) }), at, {
      hostSeen: at,
    })
    const hostTeam =
      planSchema.parse(context.room.plan).setup.role === 'playing' ? context.mine.teamId : null
    // Round results wait until every uncertain answer and ballot is settled.
    if (action === 'results' && !(await settleRound(tx, row.id, settled, hostTeam, at)))
      return { error: 'pending' }
    const next = apply(
      settled,
      { action, ...(options.discard === undefined ? {} : { discard: options.discard }) },
      at,
    )
    await tx
      .update(memberships)
      .set({ seenAt: sql`now()` })
      .where(and(eq(memberships.roomId, context.room.id), eq(memberships.role, 'host')))
    if ('error' in next) {
      if (changed(toGame(row), settled)) {
        await tx
          .update(games)
          .set({ ...fields(settled), version: sql`${games.version} + 1` })
          .where(eq(games.id, row.id))
        await bump(tx, context.room.id)
      }
      return next
    }
    await tx
      .update(games)
      .set({ ...fields(next), version: sql`${games.version} + 1` })
      .where(eq(games.id, row.id))
    if (action === 'reveal' || action === 'revealAll')
      await openBallots(tx, row.id, next, settled.revealed, hostTeam, at)
    // Finishing (normally or early) moves straight to a tie-break or the ceremony.
    if (next.status === 'finished' && settled.status !== 'finished')
      await enterFinale(tx, row.id, next, row.settings, hostTeam, at)
    return bump(tx, context.room.id)
  })
}

// The answering team is derived from the session, never from the request.
async function answerer(sessionId: string) {
  const [mine] = await reads()
    .select({
      teamId: memberships.teamId,
      roomId: memberships.roomId,
      status: memberships.status,
      live: sql<boolean>`${liveRoom}`,
    })
    .from(memberships)
    .innerJoin(rooms, eq(rooms.id, memberships.roomId))
    .where(eq(memberships.sessionId, sessionId))
    .orderBy(desc(memberships.createdAt))
    .limit(1)
  if (!mine?.teamId || mine.status !== 'active' || !mine.live) return undefined
  const [game] = await reads()
    .select({ id: games.id })
    .from(games)
    .innerJoin(entrants, and(eq(entrants.gameId, games.id), eq(entrants.teamId, mine.teamId)))
    .where(and(eq(games.roomId, mine.roomId), eq(games.status, 'playing')))
  return game ? { gameId: game.id, teamId: mine.teamId, roomId: mine.roomId } : undefined
}

// Accept iff the game accepts answers at the server's now(): one guarded statement, no room lock.
// FOR SHARE makes a concurrent lock wait for in-flight saves, and later saves re-check the row.
function guardedUpsert(
  game: string,
  team: string,
  round: number,
  position: number,
  value: string,
  seq: number,
) {
  return sql`
    with open as (
      select g.id from ${games} g
      where g.id = ${game} and g.status = 'playing' and g.round = ${round}
        and ${position} < g.visible and g.paused_at is null
        and (
          (g.stage = 'finalising' and now() < g.lock_at)
          or (g.stage = 'answering' and g.countdown_ends_at is not null
              and now() >= g.countdown_ends_at and now() < g.countdown_ends_at + interval '3 seconds'
              -- Mirrors settle(): grace applies only if the host was present when the countdown ended.
              and exists (select 1 from ${memberships} h where h.room_id = g.room_id and h.role = 'host'
                and h.status = 'active' and h.seen_at + interval '60 seconds' >= g.countdown_ends_at))
          or (g.stage = 'answering' and (g.countdown_ends_at is null or now() < g.countdown_ends_at)
              and exists (select 1 from ${memberships} h where h.room_id = g.room_id and h.role = 'host'
                and h.status = 'active' and h.seen_at > now() - interval '60 seconds'))
        )
      for share
    ),
    before as (
      select value from ${answers}
      where game_id = ${game} and team_id = ${team} and round = ${round} and position = ${position}
    )
    insert into ${answers} (game_id, team_id, round, position, value, seq, saved_at)
    select open.id, ${team}, ${round}, ${position}, ${value}::jsonb, ${seq}, now() from open
    on conflict (game_id, team_id, round, position) do update
      set value = excluded.value, seq = excluded.seq, saved_at = now()
      where ${answers}.seq < excluded.seq
    returning (select value from before) as before, value as after`
}

export async function saveAnswer(
  sessionId: string,
  input: { round: number; position: number; value: unknown; seq: number },
) {
  const who = await answerer(sessionId)
  if (!who) return { error: 'forbidden' as const }
  const db = reads()
  // Only released items of the current round are visible here, so validation never reveals
  // anything about a question the team has not seen.
  const [item] = await db
    .select({ payload: gameItems.payload })
    .from(gameItems)
    .innerJoin(games, eq(games.id, gameItems.gameId))
    .where(
      and(
        eq(gameItems.gameId, who.gameId),
        eq(games.round, input.round),
        sql`${gameItems.position} < ${games.visible}`,
        eq(gameItems.round, input.round),
        eq(gameItems.position, input.position),
      ),
    )
  if (!item) return { error: 'closed' as const }
  const question: Question = item.payload
  const options = question.type === 'multiple_choice' ? question.options : []
  const parsed = normaliseAnswer(question.type, options, input.value)
  if ('error' in parsed) return parsed
  const { rows } = await db.execute<{ before: unknown; after: unknown }>(
    guardedUpsert(
      who.gameId,
      who.teamId,
      input.round,
      input.position,
      JSON.stringify(parsed.value),
      input.seq,
    ),
  )
  const [written] = rows
  if (!written) {
    // Either closed, or this sequence (or a newer one) is already stored.
    const [stored] = await db
      .select({ seq: answers.seq })
      .from(answers)
      .where(
        and(
          eq(answers.gameId, who.gameId),
          eq(answers.teamId, who.teamId),
          eq(answers.round, input.round),
          eq(answers.position, input.position),
        ),
      )
    if (stored && stored.seq === input.seq) return { saved: true as const, seq: input.seq }
    if (stored && stored.seq > input.seq) return { error: 'stale' as const }
    return { error: 'closed' as const }
  }
  // Only a change in answered count is worth a room-wide notification; edits stay private.
  const counted = (written.before ?? null) !== null
  const counts = (written.after ?? null) !== null
  const notify = counted !== counts ? await bump(db, who.roomId) : undefined
  return { saved: true as const, seq: input.seq, ...(notify ? { notify } : {}) }
}

export async function finishRound(sessionId: string, finished: boolean) {
  const who = await answerer(sessionId)
  if (!who) return { error: 'forbidden' as const }
  const db = reads()
  const updated = await db
    .update(entrants)
    .set({
      finishedRound: finished ? sql`(select round from ${games} where id = ${who.gameId})` : null,
    })
    .where(
      and(
        eq(entrants.gameId, who.gameId),
        eq(entrants.teamId, who.teamId),
        sql`exists (select 1 from ${games} g where g.id = ${who.gameId} and g.stage = 'answering' and g.paused_at is null
          and (g.countdown_ends_at is null or now() < g.countdown_ends_at))`,
      ),
    )
    .returning({ teamId: entrants.teamId })
  if (!updated.length) return { error: 'closed' as const }
  return bump(db, who.roomId)
}

export async function admit(sessionId: string, teamId: string, accept: boolean) {
  return transact(async (tx): Promise<Change | Failure> => {
    const context = await locked(tx, sessionId)
    if (!context) return { error: 'missing' }
    if (context.mine.role !== 'host' || context.mine.status !== 'active')
      return { error: 'forbidden' }
    const roomId = context.room.id
    const [waiting] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(
          eq(memberships.roomId, roomId),
          eq(memberships.teamId, teamId),
          eq(memberships.status, 'pending'),
        ),
      )
    if (!waiting) return { error: 'missing' }
    if (!accept) {
      await tx.update(memberships).set({ status: 'removed' }).where(eq(memberships.id, waiting.id))
      await tx.delete(teams).where(eq(teams.id, teamId))
      return bump(tx, roomId)
    }
    await tx.update(memberships).set({ status: 'active' }).where(eq(memberships.id, waiting.id))
    const game = await liveGame(tx, roomId)
    // Late entrants start from zero and may answer anything already released in an open round.
    if (game) await tx.insert(entrants).values({ gameId: game.id, teamId }).onConflictDoNothing()
    return bump(tx, roomId)
  })
}
