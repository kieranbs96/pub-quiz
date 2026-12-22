import 'server-only'
import { randomInt } from 'node:crypto'
import { and, desc, eq, sql } from 'drizzle-orm'
import { loadPool } from '../questions/seed'
import { bump, liveRoom, reads, transact, type Tx } from '../rooms/connection'
import { memberships, rooms } from '../rooms/schema'
import { finalPlaces, leaders, resolveTiebreak } from './finale'
import { scoresFor } from './marking-store'
import type { Game } from './rules'
import { gameItems, games, tiebreakGuesses, tiebreaks } from './schema'
import { toGame } from './store'

type Change = { roomId: string; revision: number }
type Failure = {
  error:
    | 'forbidden'
    | 'missing'
    | 'stage'
    | 'exhausted'
    | 'closed'
    | 'invalid'
    | 'extension'
    | 'outdated'
}
export type FinaleCommand = 'tiebreak' | 'resolve' | 'extendTiebreak' | 'share' | 'step' | 'skip'
type Places = { teamId: string; rank: number; total: number }[]
const tiebreakMs = 60_000
const extendMs = 30_000
const maxExtensions = 3
const maxGuess = 1e15
const nextVersion = sql`${games.version} + 1`

// Ceremony reveal steps: one per place below the winners, then all winners together (Q98).
export function ceremonySteps(places: Places) {
  if (!places.length) return 0
  return places.filter((p) => p.rank > 1).length + 1
}

// Freeze the final order as the ceremony begins, so later departures cannot reorder it.
async function beginCeremony(
  tx: Tx,
  gameId: string,
  game: Game,
  settings: { joker: boolean },
  hostTeam: string | null,
  now: Date,
  winners: string[],
) {
  const { scores } = await scoresFor(tx, gameId, game, settings, hostTeam, now)
  const places = finalPlaces(scores, winners)
  await tx
    .update(games)
    .set({
      finale: places.length ? 'ceremony' : 'done',
      winners,
      shared: winners.length > 1,
      places,
      ceremonyStep: 0,
      version: nextVersion,
    })
    .where(eq(games.id, gameId))
}

// Called in the transaction that finishes a game: a shared top total starts a tie-break,
// otherwise the ceremony begins with the single leader as winner.
export async function enterFinale(
  tx: Tx,
  gameId: string,
  game: Game,
  settings: { joker: boolean },
  hostTeam: string | null,
  now: Date,
) {
  const { scores } = await scoresFor(tx, gameId, game, settings, hostTeam, now)
  const top = leaders(scores)
  if (top.length > 1) {
    await tx.update(games).set({ finale: 'tiebreak', winners: null }).where(eq(games.id, gameId))
    return
  }
  await beginCeremony(tx, gameId, game, settings, hostTeam, now, top)
}

// The member's current room (locked) and its latest finished game.
async function context(tx: Tx, sessionId: string) {
  const [latest] = await tx
    .select({ roomId: memberships.roomId })
    .from(memberships)
    .where(eq(memberships.sessionId, sessionId))
    .orderBy(desc(memberships.createdAt))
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
    .where(eq(games.roomId, room.id))
    .orderBy(desc(games.sequence))
    .limit(1)
    .for('update')
  if (!mine || !row || row.status !== 'finished' || !row.finale) return undefined
  const [{ now }] = (await tx.execute<{ now: string }>(sql`select clock_timestamp() as now`))
    .rows as [{ now: string }]
  const hostTeam = room.hostRole === 'playing' ? (host?.teamId ?? null) : null
  return { roomId: room.id, mine, row, game: toGame(row), hostTeam, now: new Date(now) }
}
type Context = NonNullable<Awaited<ReturnType<typeof context>>>

const ceremony = (tx: Tx, at: Context, winners: string[]) =>
  beginCeremony(tx, at.row.id, at.game, at.row.settings, at.hostTeam, at.now, winners)

async function latestTiebreak(tx: Tx, gameId: string) {
  const [last] = await tx
    .select()
    .from(tiebreaks)
    .where(eq(tiebreaks.gameId, gameId))
    .orderBy(desc(tiebreaks.number))
    .limit(1)
  return last
}

async function guessesFor(tx: Tx, gameId: string, number: number) {
  const rows = await tx
    .select({ teamId: tiebreakGuesses.teamId, value: tiebreakGuesses.value })
    .from(tiebreakGuesses)
    .where(and(eq(tiebreakGuesses.gameId, gameId), eq(tiebreakGuesses.number, number)))
  return Object.fromEntries(rows.map((r) => [r.teamId, r.value]))
}

// Contenders for the next tie-break: the closest from the last tie, or the joint leaders.
async function contendersFor(tx: Tx, at: Context) {
  const last = await latestTiebreak(tx, at.row.id)
  if (last?.outcome && last.question.type === 'numerical') {
    const result = resolveTiebreak(
      last.contenders,
      await guessesFor(tx, at.row.id, last.number),
      last.question.answer,
    )
    if (result.outcome !== 'winner') return result.contenders
  }
  const { scores } = await scoresFor(tx, at.row.id, at.game, at.row.settings, at.hostTeam, at.now)
  return leaders(scores)
}

// Q96: an unused number question from the quiz's own pool.
async function pickQuestion(tx: Tx, at: Context) {
  const used = await tx.execute<{ id: string }>(sql`
    select gi.question_id as id from ${gameItems} gi join ${games} g on g.id = gi.game_id where g.room_id = ${at.roomId}
    union select t.question->>'id' from ${tiebreaks} t join ${games} g on g.id = t.game_id where g.room_id = ${at.roomId}`)
  const taken = new Set(used.rows.map((r) => r.id))
  const pool = (await loadPool(reads(), at.row.settings.pool)).filter(
    (q) => q.type === 'numerical' && !taken.has(q.id),
  )
  return pool.length ? pool[randomInt(pool.length)] : undefined
}

async function startTiebreak(tx: Tx, at: Context): Promise<Change | Failure> {
  const open = await latestTiebreak(tx, at.row.id)
  if (open && !open.outcome) return { error: 'stage' }
  const contenders = await contendersFor(tx, at)
  // Everyone else left: the last contender standing wins without a tie-break.
  if (contenders.length < 2) {
    await ceremony(tx, at, contenders)
    return bump(tx, at.roomId)
  }
  const question = await pickQuestion(tx, at)
  if (!question) return { error: 'exhausted' }
  await tx.insert(tiebreaks).values({
    gameId: at.row.id,
    number: (open?.number ?? 0) + 1,
    question,
    contenders,
    closesAt: sql`clock_timestamp() + ${`${tiebreakMs} milliseconds`}::interval`,
  })
  await tx.update(games).set({ version: nextVersion }).where(eq(games.id, at.row.id))
  return bump(tx, at.roomId)
}

// Resolve once every contender has guessed or the time is up (Q97).
async function resolve(tx: Tx, at: Context): Promise<Change | Failure> {
  const open = await latestTiebreak(tx, at.row.id)
  if (!open || open.outcome || open.question.type !== 'numerical') return { error: 'stage' }
  const guesses = await guessesFor(tx, at.row.id, open.number)
  const everyone = open.contenders.every((t) => guesses[t] !== undefined)
  if (!everyone && open.closesAt > at.now) return { error: 'stage' }
  const result = resolveTiebreak(open.contenders, guesses, open.question.answer)
  await tx
    .update(tiebreaks)
    .set({ outcome: result.outcome })
    .where(and(eq(tiebreaks.gameId, at.row.id), eq(tiebreaks.number, open.number)))
  if (result.outcome === 'winner') await ceremony(tx, at, result.winners)
  else await tx.update(games).set({ version: nextVersion }).where(eq(games.id, at.row.id))
  return bump(tx, at.roomId)
}

async function share(tx: Tx, at: Context): Promise<Change | Failure> {
  const open = await latestTiebreak(tx, at.row.id)
  const winners = open && !open.outcome ? open.contenders : await contendersFor(tx, at)
  if (open && !open.outcome)
    await tx
      .update(tiebreaks)
      .set({ outcome: 'tie' })
      .where(and(eq(tiebreaks.gameId, at.row.id), eq(tiebreaks.number, open.number)))
  await ceremony(tx, at, winners)
  return bump(tx, at.roomId)
}

// Steps through the frozen places; joint winners appear together in the last step.
async function step(tx: Tx, at: Context, all: boolean): Promise<Change | Failure> {
  const places = at.row.places ?? []
  const steps = ceremonySteps(places)
  const next = all ? steps : Math.min(at.row.ceremonyStep + 1, steps)
  await tx
    .update(games)
    .set({
      ceremonyStep: next,
      version: nextVersion,
      ...(next >= steps ? { finale: 'done' as const } : {}),
    })
    .where(eq(games.id, at.row.id))
  return bump(tx, at.roomId)
}

async function extend(tx: Tx, at: Context): Promise<Change | Failure> {
  const extended = await tx
    .update(tiebreaks)
    .set({
      closesAt: sql`greatest(${tiebreaks.closesAt}, clock_timestamp()) + ${`${extendMs} milliseconds`}::interval`,
      extensions: sql`${tiebreaks.extensions} + 1`,
    })
    .where(
      and(
        eq(tiebreaks.gameId, at.row.id),
        sql`${tiebreaks.outcome} is null`,
        sql`${tiebreaks.extensions} < ${maxExtensions}`,
      ),
    )
    .returning({ number: tiebreaks.number })
  if (!extended.length) return { error: 'extension' }
  await tx.update(games).set({ version: nextVersion }).where(eq(games.id, at.row.id))
  return bump(tx, at.roomId)
}

export async function hostFinale(sessionId: string, command: FinaleCommand, expect?: number) {
  return transact(async (tx): Promise<Change | Failure> => {
    const at = await context(tx, sessionId)
    if (!at) return { error: 'missing' }
    if (at.mine.role !== 'host') return { error: 'forbidden' }
    // Every finale change advances the game version, so duplicates are refused.
    if (expect !== undefined && expect !== at.row.version) return { error: 'outdated' }
    const stage = at.row.finale
    if (command === 'step' || command === 'skip')
      return stage === 'ceremony' ? step(tx, at, command === 'skip') : { error: 'stage' }
    if (stage !== 'tiebreak') return { error: 'stage' }
    if (command === 'tiebreak') return startTiebreak(tx, at)
    if (command === 'resolve') return resolve(tx, at)
    if (command === 'share') return share(tx, at)
    return extend(tx, at)
  })
}

// Q19/Q97: contenders submit one sealed guess before the tie-break closes. A repeat of an
// already saved guess succeeds without changing it.
export async function guess(sessionId: string, value: number) {
  return transact(async (tx): Promise<Change | Failure> => {
    if (!Number.isFinite(value) || Math.abs(value) >= maxGuess) return { error: 'invalid' }
    const at = await context(tx, sessionId)
    if (!at) return { error: 'missing' }
    const team = at.mine.teamId
    const open = await latestTiebreak(tx, at.row.id)
    if (!team || !open || open.outcome || !open.contenders.includes(team))
      return { error: 'forbidden' }
    const [already] = await tx
      .select({ teamId: tiebreakGuesses.teamId })
      .from(tiebreakGuesses)
      .where(
        and(
          eq(tiebreakGuesses.gameId, at.row.id),
          eq(tiebreakGuesses.number, open.number),
          eq(tiebreakGuesses.teamId, team),
        ),
      )
    if (already) return bump(tx, at.roomId)
    if (open.closesAt <= at.now) return { error: 'closed' }
    await tx
      .insert(tiebreakGuesses)
      .values({ gameId: at.row.id, number: open.number, teamId: team, value })
    return bump(tx, at.roomId)
  })
}

// Read side: everything the projection needs; guesses for the open tie-break stay server-side.
export async function readFinale(gameId: string, row: typeof games.$inferSelect) {
  if (row.status !== 'finished' || !row.finale) return null
  const db = reads()
  const all = await db
    .select()
    .from(tiebreaks)
    .where(eq(tiebreaks.gameId, gameId))
    .orderBy(desc(tiebreaks.number))
  const [open] = all
  const lastResolved = all.find((t) => t.outcome)
  const guessesOf = (number: number) =>
    db
      .select({ teamId: tiebreakGuesses.teamId, value: tiebreakGuesses.value })
      .from(tiebreakGuesses)
      .where(and(eq(tiebreakGuesses.gameId, gameId), eq(tiebreakGuesses.number, number)))
  const openGuesses = open && !open.outcome ? await guessesOf(open.number) : []
  const last =
    lastResolved && lastResolved.question.type === 'numerical' && lastResolved.outcome
      ? {
          number: lastResolved.number,
          answer: lastResolved.question.answer,
          unit: lastResolved.question.unit,
          guesses: await guessesOf(lastResolved.number),
          outcome: lastResolved.outcome,
        }
      : null
  return {
    stage: row.finale,
    step: row.ceremonyStep,
    winners: row.winners,
    shared: row.shared,
    places: row.places,
    tiebreak:
      open && !open.outcome
        ? {
            number: open.number,
            question: open.question,
            contenders: open.contenders,
            closesAt: open.closesAt,
            guesses: Object.fromEntries(openGuesses.map((g) => [g.teamId, g.value])),
            resolved: false,
          }
        : null,
    last,
  }
}
