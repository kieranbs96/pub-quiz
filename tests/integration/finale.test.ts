import { sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { guess, hostFinale } from '../../src/play/finale-store'
import { hostCommand, saveAnswer, startGame } from '../../src/play/store'
import { change, readLobby } from '../../src/rooms/store'
import { cleanup, db, game, room } from './fixtures'

afterAll(cleanup)

// Finish after one round: optionally the player answers the first question correctly.
async function finishedRoom(playerScores: boolean) {
  const made = await room({ players: 1 })
  await startGame(made.host)
  await hostCommand(made.host, 'present')
  if (playerScores) await saveAnswer(made.player, { round: 0, position: 0, value: 'A', seq: 1 })
  await hostCommand(made.host, 'close')
  await db.execute(sql`update games set lock_at = now() where room_id = ${made.roomId}`)
  await hostCommand(made.host, 'revealAll')
  await hostCommand(made.host, 'results')
  expect(await hostCommand(made.host, 'end')).toHaveProperty('revision')
  return made
}
const finale = async (session: string) => (await readLobby(session))!.state.play!.finale!
const teamOf = async (session: string) => (await readLobby(session))!.state.me.teamId!

test('a clear leader goes straight to the ceremony, revealed by the host from last to first', async () => {
  const { host, player, roomId } = await finishedRoom(true)
  expect(await game(roomId)).toMatchObject({ finale: 'ceremony' })
  expect((await finale(host)).winners).toEqual([await teamOf(player)])
  expect(await hostFinale(player, 'step')).toEqual({ error: 'forbidden' })
  expect(await hostFinale(host, 'tiebreak')).toEqual({ error: 'stage' })
  await hostFinale(host, 'step')
  expect(await game(roomId)).toMatchObject({ finale: 'ceremony', ceremony_step: 1 })
  await hostFinale(host, 'skip')
  expect(await game(roomId)).toMatchObject({ finale: 'done', ceremony_step: 2 })
})

test('Q19/Q96/Q97: tied leaders play a sealed closest-number tie-break', async () => {
  const { host, player, roomId } = await finishedRoom(false)
  expect(await game(roomId)).toMatchObject({ finale: 'tiebreak' })
  expect(await guess(player, 5)).toEqual({ error: 'forbidden' })
  expect(await hostFinale(player, 'tiebreak')).toEqual({ error: 'forbidden' })
  expect(await hostFinale(host, 'tiebreak')).toHaveProperty('revision')
  expect(await hostFinale(host, 'tiebreak')).toEqual({ error: 'stage' })
  const open = (await finale(host)).tiebreak!
  expect(open.contenders.sort()).toEqual([await teamOf(host), await teamOf(player)].sort())
  const key = open.question.type === 'numerical' ? open.question.answer : 0
  expect(await guess(player, key + 1)).toHaveProperty('revision')
  // A second guess is accepted quietly but never replaces the sealed first one.
  expect(await guess(player, key)).toHaveProperty('revision')
  expect(await hostFinale(host, 'resolve')).toEqual({ error: 'stage' })
  await guess(host, key + 10)
  expect(await hostFinale(host, 'resolve')).toHaveProperty('revision')
  expect(await game(roomId)).toMatchObject({ finale: 'ceremony' })
  expect((await finale(host)).winners).toEqual([await teamOf(player)])
  expect((await finale(host)).last?.guesses).toHaveLength(2)
})

test('equally close guesses repeat; silence loses; the host can share the win', async () => {
  const { host, player, roomId } = await finishedRoom(false)
  await hostFinale(host, 'tiebreak')
  const first = (await finale(host)).tiebreak!
  const key = first.question.type === 'numerical' ? first.question.answer : 0
  await guess(player, key + 5)
  await guess(host, key - 5)
  await hostFinale(host, 'resolve')
  expect(await game(roomId)).toMatchObject({ finale: 'tiebreak' })
  // Second tie-break: only the player answers before time runs out.
  await hostFinale(host, 'tiebreak')
  await guess(player, 1)
  await db.execute(
    sql`update tiebreaks set closes_at = now() - interval '1 second' where game_id = (select id from games where room_id = ${roomId})`,
  )
  await hostFinale(host, 'resolve')
  expect((await finale(host)).winners).toEqual([await teamOf(player)])

  const other = await finishedRoom(false)
  expect(await hostFinale(other.host, 'share')).toHaveProperty('revision')
  expect(await game(other.roomId)).toMatchObject({ finale: 'ceremony', shared: true })
  expect((await finale(other.host)).winners).toHaveLength(2)
})

test('places are frozen when the ceremony starts; a team leaving changes nothing revealed', async () => {
  const { host, player, roomId } = await finishedRoom(true)
  const before = (await game(roomId)).places as { teamId: string }[]
  expect(before).toHaveLength(2)
  await change(host, { action: 'remove', teamId: await teamOf(player) })
  expect((await game(roomId)).places).toEqual(before)
  await hostFinale(host, 'step')
  const f = await finale(host)
  expect(f.step).toBe(1)
  expect(f.places).toEqual(before)
})

test('joint winners are revealed together in one final step', async () => {
  const { host, roomId } = await finishedRoom(false)
  await hostFinale(host, 'share')
  expect(await hostFinale(host, 'step')).toHaveProperty('revision')
  expect(await game(roomId)).toMatchObject({ finale: 'done', ceremony_step: 1 })
})

test('a repeated guess succeeds quietly, extensions stop at three and are version-guarded', async () => {
  const { host, player, roomId } = await finishedRoom(false)
  await hostFinale(host, 'tiebreak')
  expect(await guess(player, 5)).toHaveProperty('revision')
  expect(await guess(player, 6)).toHaveProperty('revision')
  const [{ value }] = (
    await db.execute<{ value: number }>(
      sql`select value from tiebreak_guesses tg join games g on g.id = tg.game_id where g.room_id = ${roomId}`,
    )
  ).rows as [{ value: number }]
  expect(value).toBe(5)
  const seen = Number((await game(roomId)).version)
  const [x, y] = await Promise.all([
    hostFinale(host, 'extendTiebreak', seen),
    hostFinale(host, 'extendTiebreak', seen),
  ])
  expect([x, y].filter((r) => 'revision' in r)).toHaveLength(1)
  await hostFinale(host, 'extendTiebreak')
  await hostFinale(host, 'extendTiebreak')
  expect(await hostFinale(host, 'extendTiebreak')).toEqual({ error: 'extension' })
})
