import 'server-only'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const sessionCookie = '__Host-pub-quiz'
export const sessionSeconds = 24 * 60 * 60

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

export function sessionDigest(token: string | undefined) {
  return token && /^[\w-]{43}$/.test(token) ? digest(token) : undefined
}

export function configuredPasscode() {
  const passcode = process.env.HOST_PASSCODE
  return passcode && passcode.trim().length >= 12 && passcode.length <= 128 ? passcode : undefined
}

export function matches(input: string, expected: string) {
  return timingSafeEqual(Buffer.from(digest(input)), Buffer.from(digest(expected)))
}

// Bind a grant to the unpersisted cookie and current passcode. Rotation invalidates it.
function proof(token: string, secret: string) {
  return createHmac('sha256', secret).update(token).digest('hex')
}

export function validGrant(token: string, grant: string | null | undefined) {
  const secret = configuredPasscode()
  return !!grant && !!secret && matches(grant, proof(token, secret))
}

export function newSession(secret?: string) {
  const token = randomBytes(32).toString('base64url')
  return { token, digest: digest(token), grant: secret ? proof(token, secret) : null }
}
