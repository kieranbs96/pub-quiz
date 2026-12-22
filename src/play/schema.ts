import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  doublePrecision,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { Question } from '../questions/editorial'
import type { Setup } from '../questions/setup'
import { rooms, teams } from '../rooms/schema'
import type { AnswerValue } from './view'

const instant = (name: string) => timestamp(name, { withTimezone: true })

export const games = pgTable(
  'games',
  {
    id: uuid().primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    sequence: integer().notNull(),
    settings: jsonb().$type<Setup>().notNull(),
    counts: jsonb().$type<number[]>().notNull(),
    status: text({ enum: ['playing', 'finished'] })
      .default('playing')
      .notNull(),
    round: integer().default(0).notNull(),
    stage: text({ enum: ['intro', 'answering', 'finalising', 'locked', 'results'] })
      .default('intro')
      .notNull(),
    visible: integer().default(0).notNull(),
    countdownEndsAt: instant('countdown_ends_at'),
    lockAt: instant('lock_at'),
    pausedAt: instant('paused_at'),
    pausedRemainingMs: integer('paused_remaining_ms'),
    pauseReason: text('pause_reason', { enum: ['host', 'manual'] }),
    revealed: integer().default(0).notNull(),
    // Set at start to the last round; lowered by an early finish (Q49).
    scoredLast: integer('scored_last').notNull(),
    discarded: integer(),
    // Q96–Q99: after the last round, tie-breaks then the ceremony.
    finale: text({ enum: ['tiebreak', 'ceremony', 'done'] }),
    ceremonyStep: integer('ceremony_step').default(0).notNull(),
    winners: jsonb().$type<string[]>(),
    shared: boolean().default(false).notNull(),
    // Final places frozen when the ceremony starts: teams leaving later cannot reorder them.
    places: jsonb().$type<{ teamId: string; rank: number; total: number }[]>(),
    // Optimistic guard for transitions materialised by reads.
    version: integer().default(1).notNull(),
    startedAt: instant('started_at').defaultNow().notNull(),
    endedAt: instant('ended_at'),
  },
  (table) => [
    unique('game_sequence').on(table.roomId, table.sequence),
    check(
      'game_finale',
      sql`${table.finale} is null or ${table.finale} in ('tiebreak', 'ceremony', 'done')`,
    ),
    uniqueIndex('one_live_game')
      .on(table.roomId)
      .where(sql`${table.status} = 'playing'`),
    check('game_status', sql`${table.status} in ('playing', 'finished')`),
    check(
      'game_stage',
      sql`${table.stage} in ('intro', 'answering', 'finalising', 'locked', 'results')`,
    ),
    check(
      'game_pause',
      sql`${table.pauseReason} is null or ${table.pauseReason} in ('host', 'manual')`,
    ),
  ],
)

// Frozen at start: later edits to the bank never change a running game.
export const gameItems = pgTable(
  'game_items',
  {
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    round: integer().notNull(),
    position: integer().notNull(),
    questionId: text('question_id').notNull(),
    payload: jsonb().$type<Question>().notNull(),
    // Game-only overrides: never written back to the bank (Q42).
    extraAnswers: jsonb('extra_answers').$type<string[]>().default([]).notNull(),
    voided: boolean().default(false).notNull(),
    // Ballot on the playing host's own uncertain answer (Q91).
    ballotClosesAt: timestamp('ballot_closes_at', { withTimezone: true }),
    ballotExtensions: integer('ballot_extensions').default(0).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.round, table.position] }),
    unique('game_question_once').on(table.gameId, table.questionId),
  ],
)

export const entrants = pgTable(
  'entrants',
  {
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    joinedAt: instant('joined_at').defaultNow().notNull(),
    finishedRound: integer('finished_round'),
    // Q92: reserved joker round; private until results.
    jokerRound: integer('joker_round'),
  },
  (table) => [primaryKey({ columns: [table.gameId, table.teamId] })],
)

export const answers = pgTable(
  'answers',
  {
    gameId: uuid('game_id').notNull(),
    teamId: uuid('team_id').notNull(),
    round: integer().notNull(),
    position: integer().notNull(),
    value: jsonb().$type<AnswerValue>(),
    // Per-answer ordering from the device: older or repeated writes never overwrite newer ones.
    seq: bigint({ mode: 'number' }).notNull(),
    savedAt: instant('saved_at').defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.teamId, table.round, table.position] }),
    foreignKey({
      name: 'answer_entrant',
      columns: [table.gameId, table.teamId],
      foreignColumns: [entrants.gameId, entrants.teamId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'answer_item',
      columns: [table.gameId, table.round, table.position],
      foreignColumns: [gameItems.gameId, gameItems.round, gameItems.position],
    }).onDelete('cascade'),
    index('answer_round').on(table.gameId, table.round),
  ],
)

// Rulings on uncertain or disputed answers, per team. Recomputed scores read these; nothing is
// incremented, so repeating a ruling cannot double-count.
export const rulings = pgTable(
  'rulings',
  {
    gameId: uuid('game_id').notNull(),
    teamId: uuid('team_id').notNull(),
    round: integer().notNull(),
    position: integer().notNull(),
    correct: boolean().notNull(),
    by: text({ enum: ['host', 'ballot'] }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.teamId, table.round, table.position] }),
    foreignKey({
      name: 'ruling_entrant',
      columns: [table.gameId, table.teamId],
      foreignColumns: [entrants.gameId, entrants.teamId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'ruling_item',
      columns: [table.gameId, table.round, table.position],
      foreignColumns: [gameItems.gameId, gameItems.round, gameItems.position],
    }).onDelete('cascade'),
    check('ruling_by', sql`${table.by} in ('host', 'ballot')`),
  ],
)

// Q94: the teams eligible to vote, fixed when the ballot opens. Deliberately no foreign key to
// entrants: removing or losing a team must not change who could vote or which votes count.
export const ballotVoters = pgTable(
  'ballot_voters',
  {
    gameId: uuid('game_id').notNull(),
    round: integer().notNull(),
    position: integer().notNull(),
    teamId: uuid('team_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.round, table.position, table.teamId] }),
    foreignKey({
      name: 'ballot_voter_item',
      columns: [table.gameId, table.round, table.position],
      foreignColumns: [gameItems.gameId, gameItems.round, gameItems.position],
    }).onDelete('cascade'),
  ],
)

// One vote per eligible team per ballot; kept even if the voting team later leaves.
export const votes = pgTable(
  'votes',
  {
    gameId: uuid('game_id').notNull(),
    round: integer().notNull(),
    position: integer().notNull(),
    voterTeamId: uuid('voter_team_id').notNull(),
    accept: boolean().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.round, table.position, table.voterTeamId] }),
    foreignKey({
      name: 'vote_item',
      columns: [table.gameId, table.round, table.position],
      foreignColumns: [gameItems.gameId, gameItems.round, gameItems.position],
    }).onDelete('cascade'),
  ],
)

// Q96: each tie-break freezes an unused number question and its contenders.
export const tiebreaks = pgTable(
  'tiebreaks',
  {
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    number: integer().notNull(),
    question: jsonb().$type<Question>().notNull(),
    contenders: jsonb().$type<string[]>().notNull(),
    closesAt: timestamp('closes_at', { withTimezone: true }).notNull(),
    extensions: integer().default(0).notNull(),
    // Set once resolved: 'winner', 'tie' or 'repeat'.
    outcome: text({ enum: ['winner', 'tie', 'repeat'] }),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.number] }),
    check(
      'tiebreak_outcome',
      sql`${table.outcome} is null or ${table.outcome} in ('winner', 'tie', 'repeat')`,
    ),
  ],
)

// One sealed guess per contender per tie-break; kept even if the team later leaves.
export const tiebreakGuesses = pgTable(
  'tiebreak_guesses',
  {
    gameId: uuid('game_id').notNull(),
    number: integer().notNull(),
    teamId: uuid('team_id').notNull(),
    value: doublePrecision().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.number, table.teamId] }),
    foreignKey({
      name: 'guess_tiebreak',
      columns: [table.gameId, table.number],
      foreignColumns: [tiebreaks.gameId, tiebreaks.number],
    }).onDelete('cascade'),
  ],
)
