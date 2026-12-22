import { afterAll, expect, test } from 'vitest'
import { hostCommand, startGame } from '../../src/play/store'
import { join, readLobby } from '../../src/rooms/store'
import { cleanup, game, guest, room } from './fixtures'

afterAll(cleanup)

test('reads by every role leave a running countdown at about 30 seconds', async () => {
  const { host, player, code, roomId } = await room()
  const screen = await guest()
  await join(screen, { code }, { as: 'display' })
  await startGame(host)
  await hostCommand(host, 'present')
  await hostCommand(host, 'countdown')
  // Regression: a host read once resumed a 'pause' from 1970, pushing the deadline centuries ahead.
  for (const reader of [screen, player, host, screen, host, host]) await readLobby(reader)
  const row = await game(roomId)
  const left = new Date(row.countdown_ends_at as string).getTime() - Date.now()
  expect(row.paused_at).toBeNull()
  expect(left).toBeLessThanOrEqual(31_000)
  expect(left).toBeGreaterThan(20_000)
})
