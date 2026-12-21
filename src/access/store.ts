import 'server-only'
import { and, eq, gt, lt, sql } from 'drizzle-orm'
import { database } from '../database'
import { assertDevelopment } from './development'
import { counters, sessions } from './schema'
import { sessionSeconds } from './session'

function store() {
  assertDevelopment(process.env)
  return database()
}

// Fixed application-wide budgets for the private beta. No client-selected bucket keys.
const limits = {
  host: 12,
  guest: 120,
  status: 240,
  forget: 120,
  setup: 90,
  join: 120,
  room: 600,
  react: 1200,
  token: 600,
  answer: 3000,
} as const
// Per-session budgets keyed by the server's session ID, so one device cannot starve others.
const perSession = { view: 120, room: 60, react: 40, token: 20, answer: 240 } as const

export async function consume(scope: keyof typeof limits): Promise<boolean>
export async function consume(scope: keyof typeof perSession, sessionId: string): Promise<boolean>
export async function consume(scope: string, sessionId?: string) {
  const key = sessionId ? `${scope}:${sessionId}` : scope
  const limit = sessionId
    ? perSession[scope as keyof typeof perSession]
    : limits[scope as keyof typeof limits]
  const elapsed = sql`${counters.started} <= now() - interval '1 minute'`
  const [result] = await store()
    .insert(counters)
    .values({ scope: key, hits: 1, started: sql`now()` })
    .onConflictDoUpdate({
      target: counters.scope,
      set: {
        started: sql`case when ${elapsed} then now() else ${counters.started} end`,
        hits: sql`case when ${elapsed} then 1 else ${counters.hits} + 1 end`,
      },
    })
    .returning({ hits: counters.hits })
  return !!result && result.hits <= limit
}

export async function findGrant(digest: string) {
  const [row] = await store()
    .select({ grant: sessions.grant })
    .from(sessions)
    .where(and(eq(sessions.digest, digest), gt(sessions.expiresAt, sql`now()`)))
  // null is a live guest, undefined is an absent or expired session.
  return row?.grant
}

export async function findSession(digest: string) {
  const [row] = await store()
    .select({ id: sessions.id, grant: sessions.grant })
    .from(sessions)
    .where(and(eq(sessions.digest, digest), gt(sessions.expiresAt, sql`now()`)))
  return row
}

export async function issue(digest: string, grant: string | null, previous?: string) {
  const db = store()
  const values = { digest, grant, expiresAt: sql`now() + ${sessionSeconds} * interval '1 second'` }
  if (previous) {
    const updated = await db
      .update(sessions)
      .set(values)
      .where(and(eq(sessions.digest, previous), gt(sessions.expiresAt, sql`now()`)))
      .returning({ id: sessions.id })
    if (!updated.length) throw new Error('Session changed during authorisation')
    return
  }
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, sql`now()`)),
    db.delete(counters).where(lt(counters.started, sql`now() - interval '1 hour'`)),
    db.insert(sessions).values(values),
  ])
}

export async function revoke(digest: string) {
  await store().delete(sessions).where(eq(sessions.digest, digest))
}
