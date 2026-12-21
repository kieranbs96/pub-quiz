import { expect, test } from 'vitest'
import { describeChanges } from '../../components/lobby/use-lobby'
import type { OpenLobby } from '../../src/rooms/view'

const team = (id: string, ready = false): OpenLobby['teams'][number] => ({
  id,
  name: `Team ${id}`,
  emoji: '🦉',
  colour: 'mint',
  ready,
  connected: true,
  host: false,
})
const lobby = (teams: OpenLobby['teams'], entry: 'open' | 'locked' = 'open') =>
  ({ revision: 1, entry, teams }) as unknown as OpenLobby

test('announces arrivals, departures, readiness and entry once, without a first-load flood', () => {
  expect(describeChanges(undefined, lobby([team('a')]))).toBe('')
  expect(
    describeChanges(lobby([team('a'), team('b')]), lobby([team('a', true), team('c')], 'locked')),
  ).toBe('Team a is ready. Team c joined. Team b left. Entry is locked.')
  expect(describeChanges(lobby([team('a', true)]), lobby([team('a')]))).toBe(
    'Team a is no longer ready.',
  )
  expect(describeChanges(lobby([team('a')]), lobby([team('a')]))).toBe('')
})
