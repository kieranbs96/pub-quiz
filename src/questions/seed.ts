import { createHash } from 'node:crypto'
import { and, eq, notInArray, sql } from 'drizzle-orm'
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http'
import { question, type Question } from './editorial'
import { activeQuestions, questionRevisions } from './schema'

export async function seedBank(db: NeonHttpDatabase, records: Question[]) {
  if (!records.length) throw new Error('Cannot seed an empty question bank')
  const revisions = records.map((record) => {
    // Parsing restores schema key order before hashing, independent of JSON file formatting.
    const payload = question.parse(record)
    const revision = createHash('sha256').update(JSON.stringify(payload)).digest('hex')
    return { id: payload.id, revision, payload }
  })
  const pointers = revisions.map(({ id, revision, payload }) => ({
    id,
    revision,
    status: payload.status,
  }))

  // Neon HTTP batches run in one transaction. Serialise full-bank imports without blocking reads.
  await db.batch([
    db.execute(sql`lock table ${activeQuestions} in share row exclusive mode`),
    db.insert(questionRevisions).values(revisions).onConflictDoNothing(),
    db
      .insert(activeQuestions)
      .values(pointers)
      .onConflictDoUpdate({
        target: activeQuestions.id,
        set: { revision: sql`excluded.revision`, status: sql`excluded.status` },
        setWhere: sql`${activeQuestions.revision} <> excluded.revision or ${activeQuestions.status} <> excluded.status`,
      }),
    db.delete(activeQuestions).where(
      notInArray(
        activeQuestions.id,
        pointers.map(({ id }) => id),
      ),
    ),
  ])
}

export async function loadPool(
  db: NeonHttpDatabase,
  status: Question['status'],
): Promise<Question[]> {
  const rows = await db
    .select({ id: activeQuestions.id, payload: questionRevisions.payload })
    .from(activeQuestions)
    .innerJoin(
      questionRevisions,
      and(
        eq(activeQuestions.id, questionRevisions.id),
        eq(activeQuestions.revision, questionRevisions.revision),
      ),
    )
    .where(eq(activeQuestions.status, status))
    .orderBy(activeQuestions.id)

  return rows.map(({ id, payload }) => {
    const parsed = question.safeParse(payload)
    if (!parsed.success || parsed.data.status !== status || parsed.data.id !== id) {
      throw new Error('Invalid question revision')
    }
    return parsed.data
  })
}
