import { z } from 'zod'
import type { NextRequest } from 'next/server'
import { sessionCookie, sessionDigest } from '@/src/access/session'
import { consume, findSession } from '@/src/access/store'
import { readCommand } from '@/src/read-command'
import { tokenRequest } from '@/src/rooms/realtime'
import { currentMember } from '@/src/rooms/store'

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

// Re-checked on every renewal, so a removed device loses its subscription within one token life.
export async function POST(request: NextRequest) {
  const body = await readCommand(request, z.strictObject({}), 64)
  if (typeof body === 'number') return reply({ error: 'Invalid request.' }, body)
  try {
    if (!(await consume('token'))) return reply({ error: 'Too many requests.' }, 429)
    const digest = sessionDigest(request.cookies.get(sessionCookie)?.value)
    const session = digest ? await findSession(digest) : undefined
    if (session && !(await consume('token', session.id)))
      return reply({ error: 'Too many requests.' }, 429)
    const member = session ? await currentMember(session.id) : undefined
    if (!session || !member) return reply({ error: 'Join a room first.' }, 403)
    const signed = await tokenRequest(member.roomId, session.id)
    return signed ? reply(signed) : reply({ error: 'Live updates are unavailable.' }, 503)
  } catch {
    // eslint-disable-next-line no-console -- no session or key material in logs
    console.error('Realtime token request failed')
    return reply({ error: 'Live updates are unavailable.' }, 503)
  }
}
