import { integer, pgTable, text, timestamp, uuid, index } from 'drizzle-orm/pg-core'

export const sessions = pgTable(
  'guest_sessions',
  {
    id: uuid().primaryKey().defaultRandom(),
    digest: text().unique().notNull(),
    grant: text('host_grant'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('session_expiry').on(table.expiresAt)],
)

export const counters = pgTable('access_windows', {
  scope: text().primaryKey(),
  started: timestamp({ withTimezone: true }).notNull(),
  hits: integer().notNull(),
})
