import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { parseRoomCode } from '@/src/room-code'
import {
  configuredPasscode,
  matches,
  newSession,
  sessionCookie,
  sessionDigest,
  sessionSeconds,
  validGrant,
} from '@/src/access/session'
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
  if (token !== undefined)
    response.cookies.set(sessionCookie, token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: token ? sessionSeconds : 0,
    })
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

const maxBytes = 2048

async function readCommand(request: NextRequest) {
  if (Number(request.headers.get('content-length')) > maxBytes) return 413
  const reader = request.body?.getReader()
  if (!reader) return 400
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel()
        return 413
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    const parsed = command.safeParse(JSON.parse(text + decoder.decode()))
    return parsed.success ? parsed.data : 400
  } catch {
    return 400
  } finally {
    reader.releaseLock()
  }
}

export async function POST(request: NextRequest) {
  const origin = process.env.APP_ORIGIN ?? 'http://localhost:3000'
  if (request.headers.get('origin') !== origin) return reply(403)
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(415)
  const result = await readCommand(request)
  if (typeof result === 'number') return reply(result)
  try {
    return await handle(result, request.cookies.get(sessionCookie)?.value ?? '')
  } catch {
    // eslint-disable-next-line no-console -- never log the body, cookie or database error
    console.error('Guest access storage failed')
    return reply(503)
  }
}
