import { sql } from 'drizzle-orm'
import {
  bigint,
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
    stage: text({ enum: ['intro', 'answering', 'finalising', 'locked'] })
      .default('intro')
      .notNull(),
    visible: integer().default(0).notNull(),
    countdownEndsAt: instant('countdown_ends_at'),
    lockAt: instant('lock_at'),
    pausedAt: instant('paused_at'),
    pausedRemainingMs: integer('paused_remaining_ms'),
    pauseReason: text('pause_reason', { enum: ['host', 'manual'] }),
    // Optimistic guard for transitions materialised by reads.
    version: integer().default(1).notNull(),
    startedAt: instant('started_at').defaultNow().notNull(),
    endedAt: instant('ended_at'),
  },
  (table) => [
    unique('game_sequence').on(table.roomId, table.sequence),
    uniqueIndex('one_live_game')
      .on(table.roomId)
      .where(sql`${table.status} = 'playing'`),
    check('game_status', sql`${table.status} in ('playing', 'finished')`),
    check('game_stage', sql`${table.stage} in ('intro', 'answering', 'finalising', 'locked')`),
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
