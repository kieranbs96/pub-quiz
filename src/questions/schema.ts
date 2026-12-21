import { sql } from 'drizzle-orm'
import { check, foreignKey, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core'
import type { Question } from './editorial'

export const questionRevisions = pgTable(
  'question_revisions',
  {
    id: text().notNull(),
    revision: text().notNull(),
    payload: jsonb().$type<Question>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.id, table.revision] }),
    check('question_payload_id', sql`${table.payload}->>'id' is not distinct from ${table.id}`),
  ],
)

export const activeQuestions = pgTable(
  'active_questions',
  {
    id: text().primaryKey(),
    revision: text().notNull(),
    status: text({ enum: ['draft', 'verified'] }).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'active_question_revision_fk',
      columns: [table.id, table.revision],
      foreignColumns: [questionRevisions.id, questionRevisions.revision],
    }),
    check('active_question_status', sql`${table.status} in ('draft', 'verified')`),
  ],
)
