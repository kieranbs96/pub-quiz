import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../../app/api/health/postgres/route'

const execute = vi.hoisted(() => vi.fn())
vi.mock('server-only', () => ({}))
vi.mock('drizzle-orm/neon-http', () => ({ drizzle: () => ({ execute }) }))

const token = 'test-only-credential'.repeat(2)
const request = () =>
  new Request('http://localhost/api/health/postgres', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
  })

beforeEach(() => {
  vi.stubEnv('DATABASE_PROBE_HOST', 'example.invalid')
})

test.each([undefined, 'another.invalid'])('refuses an unconfirmed target: %s', async (host) => {
  vi.stubEnv('DATABASE_PROBE_TOKEN', token)
  vi.stubEnv('DATABASE_PROBE_HOST', host)
  vi.stubEnv('DATABASE_URL', 'postgresql://user:pass@example.invalid/db')
  execute.mockResolvedValue({ rows: [{ ok: 1 }] })
  expect((await POST(request())).status).toBe(404)
  expect(execute).not.toHaveBeenCalled()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  execute.mockReset()
})

test('does not query when disabled or unauthorised', async () => {
  vi.stubEnv('DATABASE_PROBE_TOKEN', undefined)
  expect((await POST(request())).status).toBe(404)
  vi.stubEnv('DATABASE_PROBE_TOKEN', token + 'wrong')
  expect((await POST(request())).status).toBe(404)
  expect(execute).not.toHaveBeenCalled()
})

test('reports success only after the database responds', async () => {
  vi.stubEnv('DATABASE_PROBE_TOKEN', token)
  vi.stubEnv('DATABASE_URL', 'postgresql://user:pass@example.invalid/db')
  execute.mockResolvedValue({ rows: [{ ok: 1 }] })
  const result = await POST(request())
  expect(result.status).toBe(200)
  expect(await result.json()).toEqual({ postgres: 'ok' })
  expect(result.headers.get('cache-control')).toBe('no-store')
  expect(execute).toHaveBeenCalledOnce()
})

test.each(['missing', 'invalid', 'unreachable', 'unexpected'])(
  'fails closed for %s database',
  async (mode) => {
    vi.stubEnv('DATABASE_PROBE_TOKEN', token)
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.stubEnv(
      'DATABASE_URL',
      mode === 'missing'
        ? undefined
        : mode === 'invalid'
          ? 'https://example.invalid'
          : 'postgresql://user:pass@example.invalid/db',
    )
    if (mode === 'unexpected') execute.mockResolvedValue({ rows: [] })
    else execute.mockRejectedValue(new Error('private connection info'))
    const result = await POST(request())
    expect(result.status).toBe(503)
    expect(await result.json()).toEqual({ postgres: 'unavailable' })
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|pass/)
    if (mode === 'invalid' || mode === 'missing') expect(execute).not.toHaveBeenCalled()
  },
)
