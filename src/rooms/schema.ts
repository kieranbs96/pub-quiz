import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { sessions } from '../access/schema'
import type { Plan } from '../questions/plan'

const instant = (name: string) => timestamp(name, { withTimezone: true })

// The private plan stays server-side; projections never select it.
export const rooms = pgTable(
  'rooms',
  {
    id: uuid().primaryKey(),
    code: text().notNull(),
    inviteDigest: text('invite_digest').unique().notNull(),
    hostRole: text('host_role', { enum: ['playing', 'quizmaster'] }).notNull(),
    pool: text({ enum: ['draft', 'verified'] }).notNull(),
    plan: jsonb().$type<Plan>().notNull(),
    entry: text({ enum: ['open', 'locked'] })
      .default('open')
      .notNull(),
    revision: integer().default(1).notNull(),
    createdAt: instant('created_at').defaultNow().notNull(),
    lastActivityAt: instant('last_activity_at').defaultNow().notNull(),
    closedAt: instant('closed_at'),
  },
  (table) => [
    index('room_activity').on(table.lastActivityAt),
    index('room_code').on(table.code),
    check('room_code_digits', sql`${table.code} ~ '^[0-9]{6}$'`),
    check('room_host_role', sql`${table.hostRole} in ('playing', 'quizmaster')`),
    check('room_pool', sql`${table.pool} in ('draft', 'verified')`),
    check('room_entry', sql`${table.entry} in ('open', 'locked')`),
  ],
)

// Deliberately no foreign key: the lease outlives a deleted room until its cooldown ends.
export const codeLeases = pgTable(
  'code_leases',
  {
    code: text().primaryKey(),
    roomId: uuid('room_id').notNull(),
    reusableAt: instant('reusable_at'),
  },
  (table) => [index('lease_release').on(table.reusableAt)],
)

export const teams = pgTable(
  'teams',
  {
    id: uuid().primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    nameKey: text('name_key').notNull(),
    emoji: text().notNull(),
    colour: text().notNull(),
    ready: boolean().default(false).notNull(),
    createdAt: instant('created_at').defaultNow().notNull(),
  },
  (table) => [unique('team_name_per_room').on(table.roomId, table.nameKey)],
)

export const memberships = pgTable(
  'memberships',
  {
    id: uuid().primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').references(() => teams.id, { onDelete: 'set null' }),
    role: text({ enum: ['host', 'player', 'display'] }).notNull(),
    // Pending: a late arrival waiting for the host's approval.
    status: text({ enum: ['active', 'pending', 'removed'] })
      .default('active')
      .notNull(),
    // Whether the device last reported live updates (false: polling).
    live: boolean().default(true).notNull(),
    seenAt: instant('seen_at').defaultNow().notNull(),
    reactedAt: instant('reacted_at'),
    createdAt: instant('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('membership_per_session').on(table.roomId, table.sessionId),
    // One active controlling device per team.
    uniqueIndex('one_controller_per_team')
      .on(table.teamId)
      .where(sql`${table.status} = 'active' and ${table.teamId} is not null`),
    index('membership_session').on(table.sessionId, table.createdAt),
    check('membership_role', sql`${table.role} in ('host', 'player', 'display')`),
    check('membership_status', sql`${table.status} in ('active', 'pending', 'removed')`),
  ],
)
