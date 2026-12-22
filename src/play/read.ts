import 'server-only'
import { and, asc, count, desc, eq, isNotNull, sql } from 'drizzle-orm'
import { bump, reads } from '../rooms/connection'
import { memberships, teams } from '../rooms/schema'
import { settle } from './rules'
import { readFinale } from './finale-store'
import { scoresFor } from './marking-store'
import { answers, entrants, gameItems, games } from './schema'
import { changed, toGame } from './store'
import type { Game } from './rules'
import type { Answer, PlayState } from './view'

type Reader = {
  roomId: string
  membershipId: string
  hostRole: PlayState['hostRole']
  role: PlayState['role']
  teamId: string | null
  active: boolean
}
const asDate = (value: unknown) => new Date(value as string)

// A returning host records presence first and gets the previous heartbeat back from the same
// statement, so no other reader can observe the resumed game with a stale host heartbeat.
async function hostReturn(membershipId: string) {
  // The joined subquery reads the heartbeat in the statement's snapshot, before this update.
  // (A scalar subquery on a locking CTE in RETURNING yields null here, which would read as 1970.)
  const { rows } = await reads().execute<{ previous: string | null }>(sql`
    update ${memberships} m set seen_at = now()
    from (select seen_at as previous from ${memberships} where id = ${membershipId}) old
    where m.id = ${membershipId}
    returning old.previous`)
  const previous = rows[0]?.previous
  return previous ? asDate(previous) : undefined
}

// Settle the latest game at the server's time. Overdue transitions are written once, guarded by
// the game's version, so concurrent readers cannot apply the same pause or lock twice.
async function settled(reader: Reader) {
  const db = reads()
  const previous = reader.role === 'host' ? await hostReturn(reader.membershipId) : undefined
  // The game, the server clock and the host's heartbeat come from one snapshot.
  const [found] = await db
    .select({
      row: games,
      now: sql<string>`now()`,
      hostSeen: sql<string>`(select coalesce(max(h.seen_at), 'epoch') from ${memberships} h
        where h.room_id = "games"."room_id" and h.role = 'host' and h.status = 'active')`,
    })
    .from(games)
    .where(eq(games.roomId, reader.roomId))
    .orderBy(desc(games.sequence))
    .limit(1)
  if (!found) return undefined
  const { row } = found
  const now = asDate(found.now)
  const stored = toGame(row)
  let game = settle(stored, now, { hostSeen: previous ?? asDate(found.hostSeen) })
  if (reader.role === 'host') game = settle(game, now, { hostSeen: now })
  let advanced: { roomId: string; revision: number } | undefined
  let version = row.version
  if (changed(stored, game)) {
    const written = await db
      .update(games)
      .set({
        stage: game.stage,
        countdownEndsAt: game.countdownEndsAt,
        lockAt: game.lockAt,
        pausedAt: game.pausedAt,
        pausedRemainingMs: game.pausedRemainingMs,
        pauseReason: game.pauseReason,
        version: sql`${games.version} + 1`,
      })
      .where(and(eq(games.id, row.id), eq(games.version, row.version)))
      .returning({ id: games.id })
    if (written.length) {
      advanced = await bump(db, reader.roomId)
      version = row.version + 1
    } else {
      // Another reader settled first: report the current version, or the host's next
      // command would be refused as outdated.
      const [current] = await db
        .select({ version: games.version })
        .from(games)
        .where(eq(games.id, row.id))
      version = current?.version ?? row.version
    }
  }
  return { row, game, advanced, now, version }
}

async function hostDetail(gameId: string, round: number, roomId: string) {
  const db = reads()
  const answered = sql<number>`count(${answers.value}) filter (where ${answers.value} is not null and ${answers.value} <> 'null'::jsonb)`
  const [progress, [polling], admissions] = await Promise.all([
    db
      .select({
        teamId: entrants.teamId,
        answered: answered.mapWith(Number),
        finished: sql<boolean>`coalesce(${entrants.finishedRound} = ${round}, false)`,
      })
      .from(entrants)
      .leftJoin(
        answers,
        and(
          eq(answers.gameId, entrants.gameId),
          eq(answers.teamId, entrants.teamId),
          eq(answers.round, round),
        ),
      )
      .where(eq(entrants.gameId, gameId))
      .groupBy(entrants.teamId, entrants.finishedRound),
    db
      .select({ total: count() })
      .from(memberships)
      .where(
        and(
          eq(memberships.roomId, roomId),
          eq(memberships.status, 'active'),
          isNotNull(memberships.teamId),
          eq(memberships.live, false),
          sql`${memberships.seenAt} > now() - interval '45 seconds'`,
        ),
      ),
    db
      .select({ teamId: teams.id, name: teams.name, emoji: teams.emoji, colour: teams.colour })
      .from(memberships)
      .innerJoin(teams, eq(teams.id, memberships.teamId))
      .where(and(eq(memberships.roomId, roomId), eq(memberships.status, 'pending')))
      .orderBy(asc(memberships.createdAt)),
  ])
  return { progress, polling: polling?.total ?? 0, admissions }
}

async function fullMarking(
  gameId: string,
  game: Game,
  settings: { joker: boolean },
  hostTeam: string | null,
  now: Date,
  teamId: string | undefined,
): Promise<NonNullable<PlayState['marking']>> {
  const marked = await scoresFor(reads(), gameId, game, settings, hostTeam, now)
  return {
    outcome: marked.current,
    scores: marked.scores,
    jokers: Object.entries(marked.reservations).map(([team, reserved]) => ({
      teamId: team,
      reserved,
    })),
    jokersEnabled: settings.joker,
    myVotes: teamId
      ? marked.votes
          .filter((v) => v.round === game.round && v.voterTeamId === teamId)
          .map((v) => ({ position: v.position, accept: v.accept }))
      : [],
    hostTeam,
  }
}

async function lightMarking(
  gameId: string,
  settings: { joker: boolean },
  hostTeam: string | null,
): Promise<NonNullable<PlayState['marking']>> {
  const reservations = await reads()
    .select({ teamId: entrants.teamId, reserved: entrants.jokerRound })
    .from(entrants)
    .where(eq(entrants.gameId, gameId))
  return {
    outcome: { marks: {}, reviews: [], ballots: [], percent: {}, pending: false, voided: [] },
    scores: [],
    jokers: reservations,
    jokersEnabled: settings.joker,
    myVotes: [],
    hostTeam,
  }
}

export async function readPlay(
  reader: Reader,
): Promise<{ play: PlayState | null; advanced?: { roomId: string; revision: number } }> {
  const found = await settled(reader)
  if (!found) return { play: null }
  const { row, game, advanced, now, version } = found
  const db = reads()
  const items = await db
    .select({ payload: gameItems.payload })
    .from(gameItems)
    .where(and(eq(gameItems.gameId, row.id), eq(gameItems.round, game.round)))
    .orderBy(asc(gameItems.position))
  const [entrant] =
    reader.teamId && reader.active
      ? await db
          .select({ teamId: entrants.teamId, finishedRound: entrants.finishedRound })
          .from(entrants)
          .where(and(eq(entrants.gameId, row.id), eq(entrants.teamId, reader.teamId)))
      : []
  const own: Answer[] = entrant
    ? await db
        .select({ position: answers.position, value: answers.value, seq: answers.seq })
        .from(answers)
        .where(
          and(
            eq(answers.gameId, row.id),
            eq(answers.teamId, entrant.teamId),
            eq(answers.round, game.round),
          ),
        )
        .orderBy(asc(answers.position))
    : []
  const detail =
    reader.role === 'host'
      ? await hostDetail(row.id, game.round, reader.roomId)
      : { progress: [], polling: 0, admissions: [] }
  // Marks and scores are rebuilt from answers and decisions on every read.
  const [hostMember] = await db
    .select({ teamId: memberships.teamId })
    .from(memberships)
    .where(and(eq(memberships.roomId, reader.roomId), eq(memberships.role, 'host')))
  const hostTeam = reader.hostRole === 'playing' ? (hostMember?.teamId ?? null) : null
  // Full marking only once a round is locked (or the quiz is over); while questions are open,
  // only joker reservations matter, so polling devices stay cheap.
  // An always-visible leaderboard on the shared display also needs totals mid-round.
  const standingsLive = reader.role === 'display' && row.settings.leaderboard === 'always'
  const marking =
    game.stage === 'locked' ||
    game.stage === 'results' ||
    game.status === 'finished' ||
    standingsLive
      ? await fullMarking(row.id, game, row.settings, hostTeam, now, entrant?.teamId)
      : await lightMarking(row.id, row.settings, hostTeam)
  const finale = await readFinale(row.id, row)
  const play: PlayState = {
    now,
    marking,
    finale,
    hostRole: reader.hostRole,
    role: reader.role,
    categories: row.settings.rounds.map((r) => r.category),
    leaderboard: row.settings.leaderboard,
    game: {
      ...game,
      sequence: row.sequence,
      id: row.id,
      version,
    },
    items: items.map((i) => i.payload),
    entrant: entrant ?? null,
    answers: own.map((a) => ({ ...a, value: a.value ?? null })),
    ...detail,
  }
  return { play, ...(advanced ? { advanced } : {}) }
}
