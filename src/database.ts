import 'server-only'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { sql } from 'drizzle-orm'
import { z } from 'zod'

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ })

export function database() {
  const url = postgresUrl.safeParse(process.env.DATABASE_URL)
  if (!url.success) throw new Error('Invalid database configuration')
  return drizzle(neon(url.data))
}

export async function checkPostgres() {
  const result = await database().execute<{ ok: number }>(sql`select 1::integer as ok`)
  return result.rows[0]?.ok === 1
}
