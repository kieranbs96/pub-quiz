import 'server-only'
import { and, eq, lte, sql } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { bump, liveRoom, transact, type Tx } from '../rooms/connection'
import { memberships, rooms } from '../rooms/schema'
import { markAnswer, normaliseText } from './marking'
import { computeRound, maxExtensions, type RoundInput, type RoundOutcome } from './round'
import { canReserve, gameScores, jokerRound, type Mark } from './scoring'
import type { Game } from './rules'
import { answers, ballotVoters, entrants, gameItems, games, rulings, votes } from './schema'
import { toGame } from './store'

type Db = PgDatabase<PgQueryResultHKT>
type Change = { roomId: string; revision: number }
type Failure = {
  error:
    'forbidden' | 'missing' | 'stage' | 'closed' | 'invalid' | 'ballot' | 'voting' | 'extension'
}
const ballotMs = 60_000
const extendMs = 30_000
const maxExtras = 20

// Load every round up to the current one and derive marks and scores from scratch.
export async function loadMarking(
  db: Db,
  gameId: string,
  game: Game,
  hostTeam: string | null,
  now: Date,
) {
  const [items, given, ruled, cast, entered, eligible] = await Promise.all([
    db
      .select()
      .from(gameItems)
      .where(and(eq(gameItems.gameId, gameId), lte(gameItems.round, game.round))),
    db
      .select({
        teamId: answers.teamId,
        round: answers.round,
        position: answers.position,
        value: answers.value,
      })
      .from(answers)
      .where(and(eq(answers.gameId, gameId), lte(answers.round, game.round))),
    db.select().from(rulings).where(eq(rulings.gameId, gameId)),
    db.select().from(votes).where(eq(votes.gameId, gameId)),
    db
      .select({ teamId: entrants.teamId, reserved: entrants.jokerRound })
      .from(entrants)
      .where(eq(entrants.gameId, gameId)),
    db.select().from(ballotVoters).where(eq(ballotVoters.gameId, gameId)),
  ])
  const teams = entered.map((e) => e.teamId)
  const outcomes: Record<number, RoundOutcome> = {}
  for (let round = 0; round <= game.round; round++) {
    const input: RoundInput = {
      items: items
        .filter((i) => i.round === round)
        .sort((a, b) => a.position - b.position)
        .map((i) => ({
          position: i.position,
          question: i.payload,
          extras: i.extraAnswers,
          voided: i.voided,
          ballotClosesAt: i.ballotClosesAt,
          extensions: i.ballotExtensions,
        })),
      answers: given
        .filter((a) => a.round === round)
        .map((a) => ({ ...a, value: a.value ?? null })),
      rulings: ruled.filter((r) => r.round === round),
      votes: cast.filter((v) => v.round === round),
      voters: eligible.filter((v) => v.round === round),
      entrants: teams,
      hostTeam,
      now,
    }
    outcomes[round] = computeRound(input)
  }
  const marks: Record<number, Record<string, Mark[]>> = {}
  for (const [round, outcome] of Object.entries(outcomes)) {
    const count = game.counts[Number(round)] ?? 0
    marks[Number(round)] = Object.fromEntries(
      teams.map((t) => [
        t,
        Array.from({ length: count }, (_, p) => outcome.marks[t]?.[p] ?? 'blank'),
      ]),
    )
  }
  const reservations = Object.fromEntries(entered.map((e) => [e.teamId, e.reserved]))
  return { outcomes, marks, reservations, votes: cast }
}

export async function scoresFor(
  db: Db,
  gameId: string,
  game: Game,
  settings: { joker: boolean },
  hostTeam: string | null,
  now: Date,
) {
  const loaded = await loadMarking(db, gameId, game, hostTeam, now)
  return {
    ...loaded,
    current: loaded.outcomes[game.round]!,
    scores: gameScores(game, loaded.marks, loaded.reservations, settings.joker),
  }
}

// The member's current room (locked) and its live game, for marking commands.
async function context(tx: Tx, sessionId: string) {
  const [latest] = await tx
    .select({ roomId: memberships.roomId })
    .from(memberships)
    .where(eq(memberships.sessionId, sessionId))
    .orderBy(sql`${memberships.createdAt} desc`)
    .limit(1)
  if (!latest) return undefined
  const [room] = await tx
    .select({ id: rooms.id, hostRole: rooms.hostRole })
    .from(rooms)
    .where(and(eq(rooms.id, latest.roomId), liveRoom))
    .for('update')
  if (!room) return undefined
  const people = await tx
    .select({
      sessionId: memberships.sessionId,
      role: memberships.role,
      status: memberships.status,
      teamId: memberships.teamId,
    })
    .from(memberships)
    .where(eq(memberships.roomId, room.id))
  const mine = people.find((p) => p.sessionId === sessionId && p.status === 'active')
  const host = people.find((p) => p.role === 'host')
  const [row] = await tx
    .select()
    .from(games)
    .where(and(eq(games.roomId, room.id), eq(games.status, 'playing')))
    .for('update')
  if (!mine || !row) return undefined
  const hostTeam = room.hostRole === 'playing' ? (host?.teamId ?? null) : null
  // Wall-clock time after the room lock: a command that waited for the lock is judged on arrival.
  const [{ now }] = (await tx.execute<{ now: string }>(sql`select clock_timestamp() as now`))
    .rows as [{ now: string }]
  return { roomId: room.id, mine, row, game: toGame(row), hostTeam, now: new Date(now) }
}

const revealed = (game: Game, position: number) =>
  game.stage === 'locked' && position < game.revealed

const itemWhere = (gameId: string, round: number, position: number) =>
  and(eq(gameItems.gameId, gameId), eq(gameItems.round, round), eq(gameItems.position, position))

// Host rules on one anonymous group of uncertain answers; never on their own team's answer.
// Membership of the group is fixed by the automatic mark, so a group can be re-ruled consistently.
export async function rule(sessionId: string, position: number, group: string, correct: boolean) {
  return transact(async (tx): Promise<Change | Failure> => {
    const at = await context(tx, sessionId)
    if (!at) return { error: 'missing' }
    if (at.mine.role !== 'host') return { error: 'forbidden' }
    if (!revealed(at.game, position)) return { error: 'stage' }
    const [item] = await tx
      .select({ payload: gameItems.payload, extras: gameItems.extraAnswers })
      .from(gameItems)
      .where(itemWhere(at.row.id, at.game.round, position))
    if (!item) return { error: 'missing' }
    const given = await tx
      .select({ teamId: answers.teamId, value: answers.value })
      .from(answers)
      .where(
        and(
          eq(answers.gameId, at.row.id),
          eq(answers.round, at.game.round),
          eq(answers.position, position),
        ),
      )
    const teams = given
      .filter(
        (a) =>
          a.teamId !== at.hostTeam &&
          typeof a.value === 'string' &&
          normaliseText(a.value) === group &&
          markAnswer(item.payload, a.value, item.extras) === 'review',
      )
      .map((a) => a.teamId)
    if (!teams.length) return { error: 'missing' }
    await tx
      .insert(rulings)
      .values(
        teams.map((teamId) => ({
          gameId: at.row.id,
          teamId,
          round: at.game.round,
          position,
          correct,
          by: 'host' as const,
        })),
      )
      .onConflictDoUpdate({
        target: [rulings.gameId, rulings.teamId, rulings.round, rulings.position],
        set: { correct, by: 'host' },
      })
    return bump(tx, at.roomId)
  })
}

// Q42: accept an extra answer for this game, or void the question for everyone (limited by Q94).
export async function override(
  sessionId: string,
  position: number,
  change: { accept: string } | { voided: boolean },
) {
  return transact(async (tx): Promise<Change | Failure> => {
    const at = await context(tx, sessionId)
    if (!at) return { error: 'missing' }
    if (at.mine.role !== 'host') return { error: 'forbidden' }
    if (!revealed(at.game, position)) return { error: 'stage' }
    const where = itemWhere(at.row.id, at.game.round, position)
    const [item] = await tx
      .select({
        extras: gameItems.extraAnswers,
        payload: gameItems.payload,
        ballot: gameItems.ballotClosesAt,
      })
      .from(gameItems)
      .where(where)
    if (!item) return { error: 'missing' }
    if ('voided' in change) {
      // Q94: a playing host cannot void a question once a ballot on their own answer has opened.
      if (at.hostTeam && item.ballot) return { error: 'ballot' }
      await tx.update(gameItems).set({ voided: change.voided }).where(where)
      return bump(tx, at.roomId)
    }
    if (item.payload.type !== 'free_text' || !normaliseText(change.accept))
      return { error: 'invalid' }
    const known = new Set(item.extras.map(normaliseText))
    if (!known.has(normaliseText(change.accept))) {
      if (item.extras.length >= maxExtras) return { error: 'invalid' }
      await tx
        .update(gameItems)
        .set({ extraAnswers: [...item.extras, change.accept.trim()] })
        .where(where)
    }
    return bump(tx, at.roomId)
  })
}

// Q91/Q94: one vote per team recorded when the ballot opened, changeable while it is open.
export async function vote(sessionId: string, position: number, accept: boolean) {
  return transact(async (tx): Promise<Change | Failure> => {
    const at = await context(tx, sessionId)
    if (!at) return { error: 'missing' }
    const team = at.mine.teamId
    if (!team || at.mine.role === 'display' || !at.hostTeam || team === at.hostTeam)
      return { error: 'forbidden' }
    if (!revealed(at.game, position)) return { error: 'stage' }
    const [eligible] = await tx
      .select({ teamId: ballotVoters.teamId })
      .from(ballotVoters)
      .where(
        and(
          eq(ballotVoters.gameId, at.row.id),
          eq(ballotVoters.round, at.game.round),
          eq(ballotVoters.position, position),
          eq(ballotVoters.teamId, team),
        ),
      )
    if (!eligible) return { error: 'forbidden' }
    const outcome = (await loadMarking(tx, at.row.id, at.game, at.hostTeam, at.now)).outcomes[
      at.game.round
    ]!
    const ballot = outcome.ballots.find((b) => b.position === position)
    if (!ballot || ballot.outcome !== 'pending' || !ballot.closesAt || ballot.closesAt <= at.now)
      return { error: 'voting' }
    await tx
      .insert(votes)
      .values({ gameId: at.row.id, round: at.game.round, position, voterTeamId: team, accept })
      .onConflictDoUpdate({
        target: [votes.gameId, votes.round, votes.position, votes.voterTeamId],
        set: { accept },
      })
    return bump(tx, at.roomId)
  })
}

// At most three extensions, so a ballot cannot be held open indefinitely.
export async function extendBallot(sessionId: string, position: number) {
  return transact(async (tx): Promise<Change | Failure> => {
    const at = await context(tx, sessionId)
    if (!at) return { error: 'missing' }
    if (at.mine.role !== 'host') return { error: 'forbidden' }
    if (!revealed(at.game, position)) return { error: 'stage' }
    const extended = await tx
      .update(gameItems)
      .set({
        ballotClosesAt: sql`greatest(${gameItems.ballotClosesAt}, clock_timestamp()) + ${`${extendMs} milliseconds`}::interval`,
        ballotExtensions: sql`${gameItems.ballotExtensions} + 1`,
      })
      .where(
        and(
          itemWhere(at.row.id, at.game.round, position),
          sql`${gameItems.ballotClosesAt} > clock_timestamp()`,
          sql`${gameItems.ballotExtensions} < ${maxExtensions}`,
        ),
      )
      .returning({ position: gameItems.position })
    return extended.length ? bump(tx, at.roomId) : { error: 'extension' }
  })
}

// Q92: reserve, change or clear a joker until the reserved round's first question appears.
export async function reserveJoker(sessionId: string, round: number | null) {
  return transact(async (tx): Promise<Change | Failure> => {
    const at = await context(tx, sessionId)
    if (!at) return { error: 'missing' }
    const team = at.mine.teamId
    if (!team || !at.row.settings.joker) return { error: 'forbidden' }
    const [entrant] = await tx
      .select({ reserved: entrants.jokerRound })
      .from(entrants)
      .where(and(eq(entrants.gameId, at.row.id), eq(entrants.teamId, team)))
    if (!entrant) return { error: 'forbidden' }
    const progress = {
      round: at.game.round,
      visible: at.game.visible,
      plannedLast: at.game.counts.length - 1,
      scoredLast: at.game.scoredLast,
      discarded: at.game.discarded,
    }
    if (jokerRound(entrant.reserved, progress) !== null) return { error: 'stage' }
    if (round !== null && !canReserve(round, progress)) return { error: 'stage' }
    await tx
      .update(entrants)
      .set({ jokerRound: round })
      .where(and(eq(entrants.gameId, at.row.id), eq(entrants.teamId, team)))
    return bump(tx, at.roomId)
  })
}

// Open the ballot on any newly revealed item where the playing host's own answer is uncertain,
// recording its voters at that moment (Q94).
export async function openBallots(
  tx: Tx,
  gameId: string,
  game: Game,
  from: number,
  hostTeam: string | null,
  now: Date,
) {
  if (!hostTeam) return
  const outcome = (await loadMarking(tx, gameId, game, hostTeam, now)).outcomes[game.round]!
  for (const ballot of outcome.ballots) {
    if (ballot.position < from || ballot.position >= game.revealed || ballot.closesAt) continue
    await tx
      .update(gameItems)
      .set({ ballotClosesAt: sql`clock_timestamp() + ${`${ballotMs} milliseconds`}::interval` })
      .where(itemWhere(gameId, game.round, ballot.position))
    const voters = await tx
      .select({ teamId: entrants.teamId })
      .from(entrants)
      .where(and(eq(entrants.gameId, gameId), sql`${entrants.teamId} <> ${hostTeam}`))
    if (voters.length)
      await tx
        .insert(ballotVoters)
        .values(
          voters.map((v) => ({
            gameId,
            round: game.round,
            position: ballot.position,
            teamId: v.teamId,
          })),
        )
        .onConflictDoNothing()
  }
}

// Before results: report whether anything is unresolved; otherwise store each ballot's outcome
// so later changes to the room can never reopen it.
export async function settleRound(
  tx: Tx,
  gameId: string,
  game: Game,
  hostTeam: string | null,
  now: Date,
) {
  const outcome = (await loadMarking(tx, gameId, game, hostTeam, now)).outcomes[game.round]
  if (!outcome) return true
  if (outcome.pending) return false
  if (hostTeam)
    for (const ballot of outcome.ballots)
      if (ballot.outcome !== 'pending')
        await tx
          .insert(rulings)
          .values({
            gameId,
            teamId: hostTeam,
            round: game.round,
            position: ballot.position,
            correct: ballot.outcome === 'correct',
            by: 'ballot',
          })
          .onConflictDoNothing()
  return true
}
