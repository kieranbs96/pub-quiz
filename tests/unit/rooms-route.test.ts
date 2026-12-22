import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../../app/api/rooms/route'
import { POST as TOKEN } from '../../app/api/rooms/token/route'
import { consume, findSession, issue } from '../../src/access/store'
import { newSession, sessionCookie } from '../../src/access/session'
import { readHost } from '../../src/questions/plans-store'
import { preset } from '../../src/questions/setup'
import { publish, tokenRequest } from '../../src/rooms/realtime'
import { change, createRoom, join, lookup, react, readLobby } from '../../src/rooms/store'
import type { LobbyState } from '../../src/rooms/view'
import { admit, hostCommand, saveAnswer, startGame } from '../../src/play/store'
import { override, reserveJoker, rule, vote } from '../../src/play/marking-store'
import { guess, hostFinale } from '../../src/play/finale-store'

vi.mock('../../src/access/store', () => ({
  consume: vi.fn(),
  findSession: vi.fn(),
  issue: vi.fn(),
}))
vi.mock('../../src/questions/plans-store', () => ({ readHost: vi.fn() }))
vi.mock('../../src/play/marking-store', () => ({
  extendBallot: vi.fn(),
  override: vi.fn(),
  reserveJoker: vi.fn(),
  rule: vi.fn(),
  vote: vi.fn(),
}))
vi.mock('../../src/play/finale-store', () => ({ guess: vi.fn(), hostFinale: vi.fn() }))
vi.mock('../../src/play/store', () => ({
  admit: vi.fn(),
  finishRound: vi.fn(),
  hostCommand: vi.fn(),
  saveAnswer: vi.fn(),
  startGame: vi.fn(),
}))
vi.mock('../../src/rooms/realtime', () => ({
  channelFor: (id: string) => `test:room:${id}`,
  publish: vi.fn(),
  tokenRequest: vi.fn(),
}))
vi.mock('../../src/rooms/store', () => ({
  change: vi.fn(),
  createRoom: vi.fn(),
  join: vi.fn(),
  lookup: vi.fn(),
  react: vi.fn(),
  readLobby: vi.fn(),
  currentMember: vi.fn(),
}))
const origin = 'http://localhost:3000'
const pass = 'only-for-unit-tests'
const { token, grant } = newSession(pass)
const team = { name: 'Owls', emoji: '🦉', colour: 'mint' }
const send = (
  data: unknown,
  cookie: string | null = token,
  source = origin,
  route: (request: NextRequest) => Promise<Response> = POST,
) =>
  route(
    new NextRequest(origin + '/api/rooms', {
      method: 'POST',
      headers: {
        origin: source,
        'content-type': 'application/json',
        ...(cookie === null ? {} : { cookie: `${sessionCookie}=${cookie}` }),
      },
      body: JSON.stringify(data),
    }),
  )
const state = (role: 'host' | 'player'): LobbyState => ({
  now: new Date(),
  room: {
    code: '012345',
    revision: 3,
    entry: 'open',
    closed: false,
    pool: 'draft',
    hostRole: 'playing',
    categories: ['Geography'],
    hostSeen: new Date(),
  },
  teams: [],
  displays: 0,
  me: { role, status: 'active', teamId: null },
})

beforeEach(() => {
  vi.stubEnv('APP_ORIGIN', origin)
  vi.stubEnv('HOST_PASSCODE', pass)
  vi.stubEnv('ROOM_INVITE_SECRET', 'x'.repeat(43))
  vi.mocked(consume).mockResolvedValue(true)
  vi.mocked(findSession).mockResolvedValue({ id: 'session', grant: null })
})
afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
})

test('rejects other origins, unknown fields and invalid identities before touching storage', async () => {
  expect((await send({ action: 'view' }, token, 'https://evil.invalid')).status).toBe(403)
  expect((await send({ action: 'view', roomId: 'x' })).status).toBe(400)
  const bad = {
    action: 'join',
    via: { code: '012345' },
    member: { as: 'team', team: { ...team, emoji: '<b>' } },
  }
  expect((await send(bad)).status).toBe(400)
  expect((await send({ action: 'lookup', via: { code: '12345' } })).status).toBe(400)
  expect(join).not.toHaveBeenCalled()
  expect(findSession).not.toHaveBeenCalled()
})

test('only an authorised host with a prepared quiz can open a room', async () => {
  const create = { action: 'create', team }
  vi.mocked(findSession).mockResolvedValue({ id: 'session', grant: null })
  vi.mocked(readHost).mockResolvedValue({ id: 'session', grant: null, plan: null, version: null })
  expect((await send(create)).status).toBe(403)
  const plan = { setup: preset('rehearsal'), rows: [], exposed: [], history: [] }
  vi.mocked(readHost).mockResolvedValue({ id: 'session', grant, plan: null, version: null })
  expect((await send(create)).status).toBe(409)
  vi.mocked(readHost).mockResolvedValue({ id: 'session', grant, plan, version: 'v' })
  vi.mocked(createRoom).mockResolvedValue({ roomId: 'room', revision: 1 })
  expect((await send(create)).status).toBe(200)
  expect(createRoom).toHaveBeenCalledWith('session', team)
  vi.mocked(createRoom).mockResolvedValueOnce({ error: 'unprepared' })
  expect((await send(create)).status).toBe(409)
  vi.mocked(createRoom).mockResolvedValue({ error: 'hosting' })
  expect((await send(create)).status).toBe(409)
})

test('joining creates a guest session when needed and accepts an invitation instead of a code', async () => {
  vi.mocked(findSession).mockResolvedValue({ id: 'fresh', grant: null })
  vi.mocked(join).mockResolvedValue({ roomId: 'room', revision: 4 })
  const response = await send(
    { action: 'join', via: { invite: 'i'.repeat(43) }, member: { as: 'display' } },
    null,
  )
  expect(response.status).toBe(200)
  expect(response.headers.get('set-cookie')).toMatch(/HttpOnly/i)
  expect(issue).toHaveBeenCalledTimes(1)
  expect(vi.mocked(join).mock.calls[0]?.[1]).toHaveProperty('inviteDigest')
  expect(publish).toHaveBeenCalledWith('room', 'changed', { revision: 4 })
})

test('maps store refusals to clear, non-revealing errors', async () => {
  const attempt = { action: 'join', via: { code: '012 345' }, member: { as: 'team', team } }
  for (const [error, status] of [
    ['missing', 404],
    ['locked', 403],
    ['full', 409],
    ['taken', 409],
    ['removed', 403],
  ] as const) {
    vi.mocked(join).mockResolvedValueOnce({ error })
    const response = await send(attempt)
    expect(response.status, error).toBe(status)
    expect(await response.json()).toHaveProperty('error')
  }
  expect(publish).not.toHaveBeenCalled()
  vi.mocked(lookup).mockResolvedValueOnce(null)
  expect((await send({ action: 'lookup', via: { code: '012345' } })).status).toBe(404)
  vi.mocked(lookup).mockResolvedValueOnce({ entry: 'open', full: false })
  const found = await send({ action: 'lookup', via: { code: '012 345' } }, null)
  expect(await found.json()).toEqual({ room: { entry: 'open', full: false } })
  expect(vi.mocked(lookup).mock.calls[1]?.[0]).toEqual({ code: '012345' })
  vi.mocked(consume).mockResolvedValue(false)
  expect((await send(attempt)).status).toBe(429)
})

test('the view omits the invitation for players and includes it for hosts', async () => {
  vi.mocked(readLobby).mockResolvedValueOnce({
    roomId: 'room',
    membershipId: 'm',
    state: state('player'),
  })
  const player = await (await send({ action: 'view' })).json()
  expect(player.view).not.toHaveProperty('invite')
  vi.mocked(readLobby).mockResolvedValueOnce({
    roomId: 'room',
    membershipId: 'm',
    state: state('host'),
  })
  const host = await (await send({ action: 'view' })).json()
  expect(host.view.invite).toMatch(/^[\w-]{43}$/)
  expect(host.channel).toBe('test:room:room')
  vi.mocked(readLobby).mockResolvedValueOnce(null)
  expect(await (await send({ action: 'view' })).json()).toEqual({ view: null })
  expect((await send({ action: 'view' }, '')).status).toBe(200)
})

test('changes and reactions publish only after the store accepts them', async () => {
  vi.mocked(change).mockResolvedValueOnce({ error: 'forbidden' })
  expect((await send({ action: 'entry', locked: true })).status).toBe(403)
  vi.mocked(change).mockResolvedValueOnce({ roomId: 'room', revision: 9 })
  expect((await send({ action: 'remove', teamId: crypto.randomUUID() })).status).toBe(200)
  expect(publish).toHaveBeenCalledWith('room', 'changed', { revision: 9 })
  vi.mocked(react).mockResolvedValueOnce({ roomId: 'room', teamId: 't' })
  expect((await send({ action: 'react', emoji: '🦉' })).status).toBe(200)
  expect(publish).toHaveBeenLastCalledWith('room', 'reaction', { teamId: 't', emoji: '🦉' })
  vi.mocked(react).mockResolvedValueOnce({ error: 'slow' })
  expect((await send({ action: 'react', emoji: '🦉' })).status).toBe(429)
  vi.mocked(change).mockRejectedValueOnce(new Error('secret connection string'))
  const failed = await send({ action: 'close' })
  expect(failed.status).toBe(503)
  expect(await failed.text()).not.toContain('secret')
})

test('realtime tokens are issued only to active members of a live room', async () => {
  const { currentMember } = await import('../../src/rooms/store')
  const member = { id: 'm', roomId: 'room', teamId: null, status: 'active' as const, live: true }
  vi.mocked(currentMember).mockResolvedValueOnce(undefined)
  expect((await send({}, token, origin, TOKEN)).status).toBe(403)
  vi.mocked(currentMember).mockResolvedValueOnce(member)
  vi.mocked(tokenRequest).mockResolvedValueOnce({ keyName: 'k' } as never)
  const response = await send({}, token, origin, TOKEN)
  expect(response.status).toBe(200)
  expect(tokenRequest).toHaveBeenCalledWith('room', 'session')
  expect((await send({}, token, 'https://evil.invalid', TOKEN)).status).toBe(403)
  vi.mocked(currentMember).mockResolvedValueOnce(member)
  vi.mocked(tokenRequest).mockResolvedValueOnce(null)
  expect((await send({}, token, origin, TOKEN)).status).toBe(503)
})

test('each session has its own budget, and closed or removed members never learn the channel', async () => {
  vi.mocked(consume).mockImplementation(async (_scope: string, session?: string) => !session)
  expect((await send({ action: 'view' })).status).toBe(429)
  expect(readLobby).not.toHaveBeenCalled()
  expect(vi.mocked(consume).mock.calls.at(-1)).toEqual(['view', 'session'])
  vi.mocked(consume).mockResolvedValue(true)
  const closed = state('player')
  vi.mocked(readLobby).mockResolvedValueOnce({
    roomId: 'room',
    membershipId: 'm',
    state: { ...closed, room: { ...closed.room, closed: true } },
  })
  expect(await (await send({ action: 'view' })).json()).toEqual({ view: { status: 'closed' } })
})

test('answers are validated at the edge, refused clearly and only announce count changes', async () => {
  const answer = { action: 'answer', round: 0, position: 1, value: 'Paris', seq: 3 }
  expect((await send({ ...answer, round: 10 })).status).toBe(400)
  expect((await send({ ...answer, value: { nested: true } })).status).toBe(400)
  expect((await send({ ...answer, teamId: 'other' })).status).toBe(400)
  vi.mocked(saveAnswer).mockResolvedValueOnce({ error: 'closed' })
  const closed = await send(answer)
  expect(closed.status).toBe(409)
  expect((await closed.json()).error).toMatch(/wasn’t saved/)
  vi.mocked(saveAnswer).mockResolvedValueOnce({ saved: true, seq: 3 })
  expect(await (await send(answer)).json()).toEqual({ ok: true, seq: 3 })
  expect(publish).not.toHaveBeenCalled()
  vi.mocked(saveAnswer).mockResolvedValueOnce({
    saved: true,
    seq: 4,
    notify: { roomId: 'room', revision: 8 },
  })
  await send({ ...answer, seq: 4 })
  expect(publish).toHaveBeenCalledWith('room', 'progress', { revision: 8 })
  expect(vi.mocked(saveAnswer).mock.calls[0]?.[0]).toBe('session')
})

test('host play commands, starts and admissions publish only on success', async () => {
  vi.mocked(hostCommand).mockResolvedValueOnce({ error: 'paused' })
  expect((await send({ action: 'play', command: 'present' })).status).toBe(409)
  expect((await send({ action: 'play', command: 'explode' })).status).toBe(400)
  vi.mocked(hostCommand).mockResolvedValueOnce({ roomId: 'room', revision: 5 })
  expect((await send({ action: 'play', command: 'close' })).status).toBe(200)
  expect(hostCommand).toHaveBeenLastCalledWith('session', 'close', {})
  vi.mocked(startGame).mockResolvedValueOnce({ error: 'empty' })
  expect((await send({ action: 'start' })).status).toBe(409)
  vi.mocked(admit).mockResolvedValueOnce({ roomId: 'room', revision: 6 })
  const teamId = crypto.randomUUID()
  expect((await send({ action: 'admit', teamId, accept: false })).status).toBe(200)
  expect(admit).toHaveBeenCalledWith('session', teamId, false)
  expect(publish).toHaveBeenCalledTimes(2)
})

test('views pass the connection mode and announce transitions they materialised', async () => {
  vi.mocked(readLobby).mockResolvedValueOnce({
    roomId: 'room',
    membershipId: 'm',
    state: state('player'),
    advanced: { roomId: 'room', revision: 12 },
  })
  await send({ action: 'view', live: false })
  expect(readLobby).toHaveBeenCalledWith('session', false)
  expect(publish).toHaveBeenCalledWith('room', 'changed', { revision: 12 })
})

test('marking commands are validated, routed to the session and refused clearly', async () => {
  vi.mocked(hostCommand).mockResolvedValueOnce({ error: 'pending' })
  const pending = await send({ action: 'play', command: 'results' })
  expect(pending.status).toBe(409)
  expect((await pending.json()).error).toMatch(/ruling or a vote/)
  vi.mocked(hostCommand).mockResolvedValueOnce({ roomId: 'room', revision: 3 })
  await send({ action: 'play', command: 'end', discard: true })
  expect(hostCommand).toHaveBeenLastCalledWith('session', 'end', { discard: true })
  vi.mocked(hostCommand).mockResolvedValueOnce({ error: 'outdated' })
  const stale = await send({ action: 'play', command: 'present', expect: 4 })
  expect(stale.status).toBe(409)
  expect(hostCommand).toHaveBeenLastCalledWith('session', 'present', { expect: 4 })
  vi.mocked(rule).mockResolvedValueOnce({ roomId: 'room', revision: 4 })
  await send({ action: 'rule', position: 2, group: 'shakespeare', correct: true })
  expect(rule).toHaveBeenCalledWith('session', 2, 'shakespeare', true)
  expect((await send({ action: 'override', position: 0, change: { accept: '   ' } })).status).toBe(
    400,
  )
  expect(
    (await send({ action: 'override', position: 0, change: { voided: true, accept: 'x' } })).status,
  ).toBe(400)
  vi.mocked(override).mockResolvedValueOnce({ error: 'forbidden' })
  expect((await send({ action: 'override', position: 0, change: { voided: true } })).status).toBe(
    403,
  )
  vi.mocked(vote).mockResolvedValueOnce({ error: 'closed' })
  expect((await send({ action: 'vote', position: 0, accept: true })).status).toBe(409)
  expect((await send({ action: 'joker', round: 12 })).status).toBe(400)
  vi.mocked(reserveJoker).mockResolvedValueOnce({ roomId: 'room', revision: 5 })
  expect((await send({ action: 'joker', round: null })).status).toBe(200)
})

test('finale commands are validated and routed; an exhausted tie-break pool explains itself', async () => {
  expect((await send({ action: 'finale', command: 'crown' })).status).toBe(400)
  expect((await send({ action: 'guess', value: 'lots' })).status).toBe(400)
  vi.mocked(hostFinale).mockResolvedValueOnce({ error: 'exhausted' })
  const exhausted = await send({ action: 'finale', command: 'tiebreak' })
  expect(exhausted.status).toBe(409)
  expect((await exhausted.json()).error).toMatch(/joint winners/)
  vi.mocked(guess).mockResolvedValueOnce({ roomId: 'room', revision: 2 })
  expect((await send({ action: 'guess', value: 775 })).status).toBe(200)
  expect(guess).toHaveBeenCalledWith('session', 775)
})
