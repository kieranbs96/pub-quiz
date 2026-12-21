import 'server-only'
import { and, count, eq, gt, sql } from 'drizzle-orm'
import { assertDevelopment } from '../access/development'
import { sessions } from '../access/schema'
import { database } from '../database'
import { activeQuestions, questionRevisions } from './schema'
import { preparations } from './plan-schema'
import { planSchema, type Plan } from './plan'

function connection() {
  assertDevelopment(process.env)
  return database()
}

export async function readHost(digest: string) {
  const [host] = await connection()
    .select({
      id: sessions.id,
      grant: sessions.grant,
      plan: preparations.snapshot,
      version: preparations.version,
    })
    .from(sessions)
    .leftJoin(preparations, eq(sessions.id, preparations.owner))
    .where(and(eq(sessions.digest, digest), gt(sessions.expiresAt, sql`now()`)))
  if (!host) return undefined
  return { ...host, plan: host.plan ? planSchema.parse(host.plan) : null }
}

export async function inventory() {
  const category = sql<string>`${questionRevisions.payload}->>'category'`
  const rows = await connection()
    .select({ pool: activeQuestions.status, category, total: count() })
    .from(activeQuestions)
    .innerJoin(
      questionRevisions,
      and(
        eq(activeQuestions.id, questionRevisions.id),
        eq(activeQuestions.revision, questionRevisions.revision),
      ),
    )
    .groupBy(activeQuestions.status, category)
  const totals = (pool: string) =>
    Object.fromEntries(
      rows.filter((row) => row.pool === pool).map((row) => [row.category, row.total]),
    )
  return { draft: totals('draft'), verified: totals('verified') }
}

export async function savePlan(owner: string, version: string | null, snapshot: Plan) {
  const db = connection()
  // A simultaneous review must not silently overwrite the IDs already exposed by a different tab.
  const result = version
    ? await db
        .update(preparations)
        .set({ snapshot, version: sql`gen_random_uuid()` })
        .where(and(eq(preparations.owner, owner), eq(preparations.version, version)))
        .returning({ version: preparations.version })
    : await db
        .insert(preparations)
        .values({ owner, snapshot })
        .onConflictDoNothing()
        .returning({ version: preparations.version })
  return result.length === 1
}
