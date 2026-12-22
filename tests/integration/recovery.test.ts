import { sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { hostFinale } from '../../src/play/finale-store'
import { hostCommand, saveAnswer, startGame } from '../../src/play/store'
import { readLobby } from '../../src/rooms/store'
import { cleanup, db, game, room } from './fixtures'

afterAll(cleanup)
const version = async (session: string) => (await readLobby(session))!.state.play!.game.version

test('a duplicated or stale host command is refused instead of applied twice', async () => {
  const { host, roomId } = await room()
  await startGame(host)
  const seen = await version(host)
  const [first, second] = await Promise.all([
    hostCommand(host, 'present', { expect: seen }),
    hostCommand(host, 'present', { expect: seen }),
  ])
  expect([first, second].filter((r) => 'revision' in r)).toHaveLength(1)
  expect([first, second].find((r) => 'error' in r)).toEqual({ error: 'outdated' })
  expect(await game(roomId)).toMatchObject({ visible: 1 })
  // Without an expectation (older clients) the command still works.
  expect(await hostCommand(host, 'present')).toHaveProperty('revision')
})

test('replayed answers never overwrite a newer one and never double-count', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  const replay = { round: 0, position: 0, value: 'A', seq: 5 }
  const results = await Promise.all([
    saveAnswer(player, replay),
    saveAnswer(player, replay),
    saveAnswer(player, { ...replay, value: 'older', seq: 4 }),
  ])
  // Order is not guaranteed: an older edit may land first, then be overwritten by the newer one.
  expect(results.filter((r) => 'saved' in r).length).toBeGreaterThanOrEqual(2)
  const [{ value, n }] = (
    await db.execute<{ value: string; n: number }>(
      sql`select a.value, count(*) over ()::int as n from answers a join games g on g.id = a.game_id where g.room_id = ${roomId}`,
    )
  ).rows as [{ value: string; n: number }]
  expect({ value, n }).toEqual({ value: 'A', n: 1 })
})

test('a stale finale step is refused', async () => {
  const { host, player, roomId } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  await saveAnswer(player, { round: 0, position: 0, value: 'A', seq: 1 })
  await hostCommand(host, 'close')
  await db.execute(sql`update games set lock_at = now() where room_id = ${roomId}`)
  await hostCommand(host, 'revealAll')
  await hostCommand(host, 'results')
  await hostCommand(host, 'end')
  const seen = await version(host)
  expect(await hostFinale(host, 'step', seen)).toHaveProperty('revision')
  expect(await hostFinale(host, 'step', seen)).toEqual({ error: 'outdated' })
  expect(await game(roomId)).toMatchObject({ ceremony_step: 1 })
})

test('unrelated room activity, such as a team answering, does not block the host', async () => {
  const { host, player } = await room()
  await startGame(host)
  await hostCommand(host, 'present')
  const seen = await version(host)
  await saveAnswer(player, { round: 0, position: 0, value: 'A', seq: 1 })
  expect(await hostCommand(host, 'present', { expect: seen })).toHaveProperty('revision')
})
