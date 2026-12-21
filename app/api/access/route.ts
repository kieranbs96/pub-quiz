import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { parseRoomCode } from '@/src/room-code'
import { readCommand } from '@/src/read-command'
import {
  configuredPasscode,
  matches,
  newSession,
  sessionCookie,
  sessionDigest,
  validGrant,
} from '@/src/access/session'
import { setSession } from '@/src/access/cookie'
import { consume, findGrant, issue, revoke } from '@/src/access/store'

const command = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('guest'),
    code: z
      .string()
      .max(32)
      .refine((value) => parseRoomCode(value) !== null),
  }),
  z.strictObject({ action: z.literal('host'), passcode: z.string().min(1).max(128) }),
  z.strictObject({ action: z.literal('status') }),
  z.strictObject({ action: z.literal('forget') }),
])

function reply(status: number, canHost = false, token?: string) {
  const response = NextResponse.json(
    { canHost },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
  if (token !== undefined) setSession(response, token)
  if (status === 429) response.headers.set('Retry-After', '60')
  return response
}

async function handle(data: z.infer<typeof command>, token: string) {
  if (!(await consume(data.action))) return reply(429)
  const previous = sessionDigest(token)
  if (data.action === 'forget') {
    if (previous) await revoke(previous)
    return reply(200, false, '')
  }
  const secret = data.action === 'host' ? configuredPasscode() : undefined
  if (data.action === 'host') {
    if (!secret) return reply(503)
    if (!matches(data.passcode, secret)) return reply(401)
  }
  const grant = previous ? await findGrant(previous) : undefined
  if (data.action === 'status' || (data.action === 'guest' && grant !== undefined)) {
    return reply(200, validGrant(token, grant))
  }
  const next = newSession(secret)
  await issue(next.digest, next.grant, grant !== undefined ? previous : undefined)
  return reply(200, !!secret, next.token)
}

export async function POST(request: NextRequest) {
  const result = await readCommand(request, command, 2048)
  if (typeof result === 'number') return reply(result)
  try {
    return await handle(result, request.cookies.get(sessionCookie)?.value ?? '')
  } catch {
    // eslint-disable-next-line no-console -- never log the body, cookie or database error
    console.error('Guest access storage failed')
    return reply(503)
  }
}
