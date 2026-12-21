import 'server-only'
// Server-side package: on an account billed by monthly active users the classic SDK is refused.
import { createHash, createHmac } from 'node:crypto'
import { createHttpClient } from '@ably/pubsub-server'

// Development namespace. Preview and production must use their own Ably apps and keys.
const namespace = 'pubquiz-dev'
// Short tokens: a removed device stops receiving notifications within five minutes.
const tokenMilliseconds = 5 * 60 * 1000

export function channelFor(roomId: string) {
  return `${namespace}:room:${roomId}`
}

// Neon is authoritative: a failed notification is logged, never surfaced as a failed command.
export async function publish(
  roomId: string,
  name: 'changed' | 'progress' | 'reaction',
  data: object,
) {
  const key = process.env.ABLY_ROOT_KEY
  if (!key) return false
  try {
    await createHttpClient({ key }).channels.get(channelFor(roomId)).publish(name, data)
    return true
  } catch {
    // eslint-disable-next-line no-console -- no key, room or payload in logs
    console.error('Realtime notification failed')
    return false
  }
}

// Signed locally with a subscribe-only key: browsers can listen to one room and never publish.
// The client ID is a keyed pseudonym of the guest session: stable, so a device counts once
// towards monthly active users, but never the session's database identifier.
export function clientIdFor(sessionId: string, key: string) {
  return createHmac('sha256', createHash('sha256').update(key).digest())
    .update(`ably-client:${sessionId}`)
    .digest('base64url')
}

export async function tokenRequest(roomId: string, sessionId: string) {
  const key = process.env.ABLY_SUBSCRIBE_ONLY_KEY
  if (!key) return null
  return createHttpClient({ key }).auth.createTokenRequest({
    clientId: clientIdFor(sessionId, key),
    capability: JSON.stringify({ [channelFor(roomId)]: ['subscribe'] }),
    ttl: tokenMilliseconds,
  })
}
