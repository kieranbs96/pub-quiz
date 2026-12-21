import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../../app/api/setup/route'
import { consume } from '../../src/access/store'
import { sessionCookie, newSession } from '../../src/access/session'
import { readHost, inventory, savePlan } from '../../src/questions/plans-store'
import { loadPool } from '../../src/questions/seed'
import { preset } from '../../src/questions/setup'
import { type Question } from '../../src/questions/editorial'

vi.mock('../../src/questions/plans-store', () => ({
  readHost: vi.fn(),
  inventory: vi.fn(),
  savePlan: vi.fn(),
}))
vi.mock('../../src/questions/seed', () => ({ loadPool: vi.fn() }))
vi.mock('../../src/database', () => ({ database: () => ({}) }))
vi.mock('../../src/access/store', () => ({ consume: vi.fn() }))
const origin = 'http://localhost:3000'
const pass = 'only-for-unit-tests'
const { token, grant } = newSession(pass)
const get = { action: 'inventory' }
const make = { action: 'prepare', setup: preset('rehearsal'), history: [] }
const send = (cmd: unknown, cookie = token, source = origin) =>
  POST(
    new NextRequest(origin + '/api/setup', {
      method: 'POST',
      headers: {
        origin: source,
        cookie: `${sessionCookie}=${cookie}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(cmd),
    }),
  )
const bank: Question[] = Array.from({ length: 20 }, (_, i) => ({
  id: `q-001-${String(i).padStart(3, '0')}`,
  type: 'free_text',
  answer: 'SECRET',
  acceptedAnswers: [],
  category: i % 2 ? 'Geography' : 'General Knowledge',
  status: 'draft',
  lastVerifiedAt: null,
  regionTags: ['uk'],
  prompt: `Private ${i}`,
  source: { publisher: 'Example', title: 'QA', url: 'https://example.org' },
  difficulty: 'easy',
  explanation: 'Test',
}))

beforeEach(() => {
  vi.stubEnv('APP_ORIGIN', origin)
  vi.stubEnv('HOST_PASSCODE', pass)
  vi.mocked(consume).mockResolvedValue(true)
  vi.mocked(readHost).mockResolvedValue({ id: 'id', grant, plan: null, version: null })
  vi.mocked(loadPool).mockResolvedValue(bank)
  vi.mocked(savePlan).mockResolvedValue(true)
})
afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
})

test('requires a valid host session and same origin for all setup commands', async () => {
  expect((await send(get, '')).status).toBe(403)
  expect((await send(get, token, 'https://other.invalid')).status).toBe(403)
  expect((await send({ ...make, owner: 'id' })).status).toBe(400)
  vi.mocked(readHost).mockResolvedValueOnce(undefined)
  expect((await send(get)).status).toBe(403)
  vi.stubEnv('HOST_PASSCODE', 'different-secret')
  expect((await send(make)).status).toBe(403)
  expect(loadPool).not.toHaveBeenCalled()
  expect(inventory).not.toHaveBeenCalled()
})

test('sends counts only for inventory, scoped to the host', async () => {
  vi.mocked(inventory).mockResolvedValue({ verified: {}, draft: { Geography: 10 } })
  expect(await (await send(get)).json()).toEqual({
    availability: { verified: {}, draft: { Geography: 10 } },
    view: null,
  })
  expect(loadPool).not.toHaveBeenCalled()
})

test('saves the private plan before releasing a role-filtered view and handles conflicts', async () => {
  const result = await send(make)
  expect(result.status).toBe(200)
  expect(await result.text()).not.toMatch(/Private|SECRET|q-001/)
  expect(savePlan).toHaveBeenCalledOnce()
  vi.mocked(savePlan).mockResolvedValue(false)
  expect((await send(make)).status).toBe(409)
})

test('missing plans, shortages and rate limits are explicit and do not write', async () => {
  expect((await send({ action: 'regenerate', round: 0 })).status).toBe(409)
  expect((await send({ ...make, setup: preset('classic') })).status).toBe(422)
  vi.mocked(consume).mockResolvedValue(false)
  expect((await send(make)).status).toBe(429)
  expect(savePlan).not.toHaveBeenCalled()
})
