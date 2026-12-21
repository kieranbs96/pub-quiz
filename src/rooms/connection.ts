import 'server-only'
import { Pool } from '@neondatabase/serverless'
import { sql } from 'drizzle-orm'
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { assertDevelopment } from '../access/development'
import { database } from '../database'
import { rooms } from './schema'

export type Tx = Parameters<Parameters<NeonDatabase['transaction']>[0]>[0]

export const liveRoom = sql`${rooms.closedAt} is null and ${rooms.lastActivityAt} > now() - interval '24 hours'`

// Interactive transactions need the WebSocket Pool; it must not outlive the request.
export async function transact<T>(work: (tx: Tx) => Promise<T>) {
  const pool = new Pool({ connectionString: assertDevelopment(process.env) })
  try {
    return await drizzle({ client: pool }).transaction(work)
  } finally {
    await pool.end()
  }
}

// Single statements over HTTP, still pinned to the approved development endpoint.
export function reads() {
  assertDevelopment(process.env)
  return database()
}

// Bump the room revision so every device refetches its own view.
export async function bump<H extends PgQueryResultHKT>(tx: PgDatabase<H>, roomId: string) {
  const [room] = await tx
    .update(rooms)
    .set({ revision: sql`${rooms.revision} + 1`, lastActivityAt: sql`now()` })
    .where(sql`${rooms.id} = ${roomId}`)
    .returning({ revision: rooms.revision })
  return { roomId, revision: room!.revision }
}
