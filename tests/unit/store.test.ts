import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { consume, findGrant, issue, revoke } from '../../src/access/store'

// Keep the real Drizzle adapter and replace the network boundary only.
const query = vi.hoisted(() => vi.fn())
vi.mock('@neondatabase/serverless', () => ({
  neon: () => ({ query, transaction: (calls: Promise<unknown>[]) => Promise.all(calls) }),
}))

beforeEach(() => {
  vi.stubEnv('NEON_BRANCH', 'development')
  vi.stubEnv('NEON_BRANCH_ID', 'br-frosty-mud-bj8wwb2x')
  vi.stubEnv(
    'DATABASE_URL',
    'postgresql://ep-green-cake-bjuinlth-pooler.c-3.eu-west-2.aws.neon.tech/db',
  )
  query.mockResolvedValue({ rows: [] })
})
afterEach(() => {
  vi.unstubAllEnvs()
  query.mockReset()
})

test('rate limit is based on atomic counter results and fails closed', async () => {
  query.mockResolvedValueOnce({ rows: [[12]] }).mockResolvedValueOnce({ rows: [[13]] })
  expect(await consume('host')).toBe(true)
  expect(await consume('host')).toBe(false)
  expect(await consume('host')).toBe(false)
  expect(query.mock.calls[0]?.[0]).toContain('on conflict')
})

test('distinguishes guests from absent sessions and binds values separately', async () => {
  query.mockResolvedValueOnce({ rows: [[null]] })
  expect(await findGrant('guest-token')).toBeNull()
  expect(await findGrant('missing')).toBeUndefined()
  await revoke('guest-token')
  for (const [statement, params] of query.mock.calls) {
    expect(statement).not.toContain('guest-token')
    expect(params).toHaveLength(1)
  }
})

test('new sessions prune expired entries; stale rotation never inserts a new grant', async () => {
  await issue('new', null)
  // Expired sessions and stale rate-limit windows are pruned alongside the insert.
  expect(query).toHaveBeenCalledTimes(3)
  await expect(issue('replaced', 'proof', 'expired')).rejects.toThrow(/Session changed/)
  expect(query).toHaveBeenCalledTimes(4)
  query.mockResolvedValueOnce({ rows: [['id']] })
  await expect(issue('replaced', 'proof', 'new')).resolves.toBeUndefined()
})
