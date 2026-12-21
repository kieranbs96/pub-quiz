import { jsonb, pgTable, uuid } from 'drizzle-orm/pg-core'
import { sessions } from '../access/schema'
import type { Plan } from './plan'

// One private preparation per session. Never attach a draft preparation to a live room.
export const preparations = pgTable('quiz_preparations', {
  owner: uuid()
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  version: uuid().defaultRandom().notNull(),
  snapshot: jsonb().$type<Plan>().notNull(),
})
