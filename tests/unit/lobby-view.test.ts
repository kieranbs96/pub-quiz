import { expect, test } from 'vitest'
import { projectLobby, type LobbyState } from '../../src/rooms/view'

const now = new Date('2026-12-21T20:00:00Z')
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000)
const state = (role: 'host' | 'player' | 'display', status = 'active' as const): LobbyState => ({
  now,
  room: {
    code: '012345',
    revision: 7,
    entry: 'open',
    closed: false,
    pool: 'draft',
    hostRole: 'playing',
    categories: ['General Knowledge', 'Geography'],
    hostSeen: ago(5),
  },
  teams: [
    { id: 't1', name: 'Hosts', emoji: '🦉', colour: 'mint', ready: true, seen: ago(2), host: true },
    {
      id: 't2',
      name: 'Late',
      emoji: '🐙',
      colour: 'sky',
      ready: false,
      seen: ago(90),
      host: false,
    },
  ],
  displays: 1,
  me: { role, status, teamId: role === 'player' ? 't2' : role === 'host' ? 't1' : null },
})

test('players see the roster, their own team and the code, never the invite or controls', () => {
  const view = projectLobby(state('player'), 'invite-token')
  expect(view).toMatchObject({
    status: 'open',
    revision: 7,
    code: '012345',
    rehearsal: true,
    rounds: ['General Knowledge', 'Geography'],
    you: { role: 'player', teamId: 't2', canManage: false },
    capacity: { teams: 2, max: 20, ready: 1 },
  })
  expect(view).not.toHaveProperty('invite')
  expect(view.status === 'open' && view.teams).toEqual([
    {
      id: 't1',
      name: 'Hosts',
      emoji: '🦉',
      colour: 'mint',
      ready: true,
      connected: true,
      host: true,
    },
    {
      id: 't2',
      name: 'Late',
      emoji: '🐙',
      colour: 'sky',
      ready: false,
      connected: false,
      host: false,
    },
  ])
})

test('hosts and displays get the invitation; only hosts can manage', () => {
  expect(projectLobby(state('host'), 'tok')).toMatchObject({
    invite: 'tok',
    you: { canManage: true },
  })
  expect(projectLobby(state('display'), 'tok')).toMatchObject({
    invite: 'tok',
    you: { role: 'display', teamId: null, canManage: false },
  })
})

test('shows when the host has been away for more than a minute', () => {
  const away = state('player')
  expect(projectLobby({ ...away, room: { ...away.room, hostSeen: ago(61) } })).toMatchObject({
    hostAway: true,
  })
  expect(projectLobby(away)).toMatchObject({ hostAway: false })
})

test('removed members and closed rooms learn nothing else', () => {
  expect(projectLobby(state('player', 'removed' as never), 'tok')).toEqual({ status: 'removed' })
  const closed = state('host')
  expect(projectLobby({ ...closed, room: { ...closed.room, closed: true } }, 'tok')).toEqual({
    status: 'closed',
  })
})
