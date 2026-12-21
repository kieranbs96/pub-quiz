import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { roomRequest } from '../../src/rooms/client'
import { nameKey, randomIdentity } from '../../src/rooms/identity'
import { inviteDigest, inviteToken } from '../../src/rooms/invite'
import { channelFor, publish, tokenRequest } from '../../src/rooms/realtime'

const ably = vi.hoisted(() => ({ publish: vi.fn(), createTokenRequest: vi.fn() }))
vi.mock('@ably/pubsub-server', () => ({
  createHttpClient: () => ({
    channels: { get: () => ({ publish: ably.publish }) },
    auth: { createTokenRequest: ably.createTokenRequest },
  }),
}))

beforeEach(() => vi.stubEnv('ROOM_INVITE_SECRET', 's'.repeat(43)))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

test('invitations are stable per room, distinct across rooms and fail closed without a secret', () => {
  const first = inviteToken('room-a')
  expect(first).toMatch(/^[\w-]{43}$/)
  expect(inviteToken('room-a')).toBe(first)
  expect(inviteToken('room-b')).not.toBe(first)
  expect(inviteDigest(first)).not.toContain(first)
  vi.stubEnv('ROOM_INVITE_SECRET', 'short')
  expect(() => inviteToken('room-a')).toThrow(/configuration/)
})

test('notifications never fail a committed command and tokens only grant subscribe', async () => {
  expect(await publish('r', 'changed', { revision: 1 })).toBe(false)
  vi.stubEnv('ABLY_ROOT_KEY', 'app.key:secret')
  ably.publish.mockResolvedValueOnce(undefined)
  expect(await publish('r', 'changed', { revision: 2 })).toBe(true)
  ably.publish.mockRejectedValueOnce(new Error('network'))
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  expect(await publish('r', 'changed', { revision: 3 })).toBe(false)

  expect(await tokenRequest('r', 'session')).toBeNull()
  vi.stubEnv('ABLY_SUBSCRIBE_ONLY_KEY', 'app.sub:secret')
  ably.createTokenRequest.mockResolvedValueOnce({ keyName: 'app.sub' })
  await tokenRequest('r', 'session')
  const params = ably.createTokenRequest.mock.calls[0]?.[0]
  expect(params.clientId).toMatch(/^[\w-]{43}$/)
  expect(params.clientId).not.toContain('session')
  expect(params.ttl).toBe(5 * 60 * 1000)
  expect(JSON.parse(params.capability)).toEqual({ [channelFor('r')]: ['subscribe'] })
})

test('the browser helper reports server and network errors without throwing', async () => {
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  fetcher.mockResolvedValueOnce(Response.json({ error: 'Room closed.' }, { status: 404 }))
  expect(await roomRequest({ action: 'view' })).toEqual({ status: 404, error: 'Room closed.' })
  fetcher.mockResolvedValueOnce(Response.json({ nope: 1 }, { status: 500 }))
  expect((await roomRequest({ action: 'view' })).error).toMatch(/Can’t reach/)
  fetcher.mockResolvedValueOnce(Response.json({ view: null }))
  expect(await roomRequest({ action: 'view' })).toEqual({ status: 200, view: null })
  fetcher.mockRejectedValueOnce(new TypeError('offline'))
  expect((await roomRequest({ action: 'view' })).error).toMatch(/connection/)
})

test('random names fall back to a numbered team when every suggestion is taken', () => {
  const taken = new Set<string>()
  for (let i = 0; i < 300; i++) taken.add(nameKey(randomIdentity(taken).name))
  expect(randomIdentity(taken).name).toMatch(/^Team \d{4}$/)
})
