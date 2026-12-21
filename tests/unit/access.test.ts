import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../../app/api/access/route'
import { consume, findGrant, issue, revoke } from '../../src/access/store'
import { sessionCookie } from '../../src/access/session'

vi.mock('../../src/access/store', () => ({
  consume: vi.fn(),
  findGrant: vi.fn(),
  issue: vi.fn(),
  revoke: vi.fn(),
}))
const origin = 'http://localhost:3000'
const secret = 'test-only-host-passphrase'
const guest = { action: 'guest', code: '012 345' }
const host = { action: 'host', passcode: secret }
const token = 'a'.repeat(43)
const call = (data: unknown, cookie = '', source = origin) =>
  POST(
    new NextRequest(origin + '/api/access', {
      method: 'POST',
      headers: {
        origin: source,
        'content-type': 'application/json',
        cookie: `${sessionCookie}=${cookie}`,
      },
      body: JSON.stringify(data),
    }),
  )
beforeEach(() => {
  vi.stubEnv('HOST_PASSCODE', secret)
  vi.stubEnv('APP_ORIGIN', origin)
  vi.mocked(consume).mockResolvedValue(true)
  vi.mocked(findGrant).mockResolvedValue(undefined)
})
afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
})

test('denies cross-origin requests and invalid payloads before storage', async () => {
  expect((await call(host, '', 'https://other.invalid')).status).toBe(403)
  expect((await call({ ...guest, code: '12345' })).status).toBe(400)
  expect((await call({ ...guest, isHost: true })).status).toBe(400)
  expect(consume).not.toHaveBeenCalled()
})

test('limits actual request bytes even without a length header', async () => {
  const response = await call({ action: 'host', passcode: 'é'.repeat(1100) })
  expect(response.status).toBe(413)
  expect(consume).not.toHaveBeenCalled()
})

test('issues a guest cookie but never a host grant for a valid code', async () => {
  const response = await call(guest)
  expect(await response.json()).toEqual({ canHost: false })
  const cookie = response.headers.get('set-cookie') ?? ''
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=lax', 'Path=/'])
    expect(cookie.toLowerCase()).toContain(flag.toLowerCase())
  expect(issue).toHaveBeenCalledWith(expect.any(String), null, undefined)
  expect(cookie).not.toContain(vi.mocked(issue).mock.calls[0]![0])
})

test('rejects incorrect, missing and throttled passcodes', async () => {
  expect((await call({ ...host, passcode: 'bad' })).status).toBe(401)
  vi.stubEnv('HOST_PASSCODE', undefined)
  expect((await call(host)).status).toBe(503)
  vi.mocked(consume).mockResolvedValue(false)
  expect((await call(host)).status).toBe(429)
  expect(issue).not.toHaveBeenCalled()
})

test('rotates on privilege change, remembers grant and invalidates after passcode change', async () => {
  vi.mocked(findGrant).mockResolvedValue(null)
  const response = await call(host, token)
  expect(await response.json()).toEqual({ canHost: true })
  const newToken = response.cookies.get(sessionCookie)!.value
  expect(newToken).not.toEqual(token)
  const [digest, grant, oldDigest] = vi.mocked(issue).mock.calls[0]!
  expect(digest).not.toBe(newToken)
  expect(oldDigest).not.toBe(token)
  expect(grant).toBeTruthy()
  vi.mocked(findGrant).mockResolvedValue(grant)
  expect(await (await call({ action: 'status' }, newToken)).json()).toEqual({ canHost: true })
  vi.stubEnv('HOST_PASSCODE', 'a-replacement-secret')
  expect(await (await call({ action: 'status' }, newToken)).json()).toEqual({ canHost: false })
  expect((await call(guest, newToken)).cookies.get(sessionCookie)).toBeUndefined()
})

test('forget revokes the session and clears the cookie', async () => {
  const response = await call({ action: 'forget' }, token)
  expect(revoke).toHaveBeenCalledOnce()
  expect(response.cookies.get(sessionCookie)?.value).toBe('')
})

test('storage errors do not expose secrets or authorise the caller', async () => {
  vi.mocked(consume).mockRejectedValue(new Error(secret))
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const response = await call(host)
  expect(response.status).toBe(503)
  expect(await response.text()).not.toContain(secret)
  expect(JSON.stringify(log.mock.calls)).not.toContain(secret)
  log.mockRestore()
})
