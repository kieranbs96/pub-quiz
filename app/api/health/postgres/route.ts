import { checkPostgres } from '../../../../src/database'

const headers = { 'Cache-Control': 'no-store' }

export async function POST(request: Request) {
  const token = process.env.DATABASE_PROBE_TOKEN
  if (!token || token.length < 32 || request.headers.get('authorization') !== `Bearer ${token}`) {
    return new Response(null, { status: 404, headers })
  }

  // Require an independently selected endpoint, not just whatever .env.local points at.
  const expectedHost = process.env.DATABASE_PROBE_HOST
  const target = URL.parse(process.env.DATABASE_URL ?? '')
  if (!expectedHost || (target && target.hostname !== expectedHost)) {
    return new Response(null, { status: 404, headers })
  }

  try {
    if (await checkPostgres()) return Response.json({ postgres: 'ok' }, { headers })
  } catch (error) {
    // Driver errors can include credentials and hostnames. Never log the raw message.
    // eslint-disable-next-line no-console -- server-side diagnostics only
    console.error('Postgres probe failed', error instanceof Error ? error.name : 'Unknown error')
  }
  return Response.json({ postgres: 'unavailable' }, { status: 503, headers })
}
