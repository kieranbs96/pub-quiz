import 'server-only'
import { createHmac } from 'node:crypto'
import { digest } from '../access/session'

function secret() {
  const value = process.env.ROOM_INVITE_SECRET
  if (!value || value.length < 32) throw new Error('Invalid invitation configuration')
  return value
}

// Derived, never stored: only its digest is persisted. Closing the room retires the link.
export function inviteToken(roomId: string) {
  return createHmac('sha256', secret()).update(`invite:${roomId}`).digest('base64url')
}

export function inviteDigest(token: string) {
  return digest(token)
}

export const invitePattern = /^[\w-]{43}$/
