import { sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { extendBallot, override, reserveJoker, rule, vote } from '../../src/play/marking-store'
import { admit, finishRound, hostCommand, saveAnswer, startGame } from '../../src/play/store'
import { projectLobby } from '../../src/rooms/view'
import { change, join, react, readLobby } from '../../src/rooms/store'
import { cleanup, db, guest, plan, room } from './fixtures'

afterAll(cleanup)

async function withDisplay(leaderboard: 'round' | 'always' = 'round') {
  const made = await room({ players: 1, using: { ...plan, setup: { ...plan.setup, leaderboard } } })
  const screen = await guest()
  expect(await join(screen, { code: made.code }, { as: 'display' })).toHaveProperty('revision')
  return { ...made, screen }
}
const tv = async (screen: string) => {
  const lobby = (await readLobby(screen))!
  const view = projectLobby(lobby.state)
  if (view.status !== 'open' || !view.game) throw new Error('no game')
  return view.game
}

test('a display can read the presentation but every write is refused', async () => {
  const { host, player, screen, roomId } = await withDisplay()
  await startGame(host)
  for (const attempt of [
    startGame(screen),
    hostCommand(screen, 'present'),
    hostCommand(screen, 'end', { discard: true }),
    saveAnswer(screen, { round: 0, position: 0, value: 'x', seq: 1 }),
    finishRound(screen, true),
    reserveJoker(screen, 1),
    vote(screen, 0, true),
    rule(screen, 0, 'a', true),
    override(screen, 0, { voided: true }),
    admit(screen, crypto.randomUUID(), true),
    change(screen, { action: 'ready', ready: true }),
    extendBallot(screen, 0),
    change(screen, { action: 'entry', locked: true }),
    change(screen, { action: 'remove', teamId: crypto.randomUUID() }),
    change(screen, { action: 'close' }),
    change(screen, { action: 'team', team: { name: 'Hijack', emoji: '🦉', colour: 'mint' } }),
    react(screen),
  ])
    expect(await attempt, 'display write').toHaveProperty('error')
  await hostCommand(host, 'present')
  await saveAnswer(player, { round: 0, position: 0, value: 'A', seq: 2 })
  const open = await tv(screen)
  expect(open.display?.current?.prompt).toBe('Free 1')
  expect(JSON.stringify(open)).not.toMatch(/"answer"|"sheet"|"host"|"mark"|Fixture/)
  await hostCommand(host, 'close')
  await db.execute(sql`update games set lock_at = now() where room_id = ${roomId}`)
  await hostCommand(host, 'reveal')
  const shown = await tv(screen)
  // The percentage counts teams that answered something this round (only the player did).
  expect(shown.display?.reveals.at(-1)).toMatchObject({
    prompt: 'Free 1',
    answer: 'A',
    percent: 100,
  })
  expect(shown.display?.standings).toBeNull()
  await hostCommand(host, 'revealAll')
  await hostCommand(host, 'results')
  const results = await tv(screen)
  expect(results.display?.standings?.map((s) => s.total).sort()).toEqual([0, 1])
})

test('an always-visible leaderboard shows completed rounds on the display mid-round', async () => {
  const { host, player, screen, roomId } = await withDisplay('always')
  await startGame(host)
  expect((await tv(screen)).display?.standings).toHaveLength(2)
  await hostCommand(host, 'present')
  await saveAnswer(player, { round: 0, position: 0, value: 'A', seq: 1 })
  expect((await tv(screen)).display?.standings?.every((s) => s.total === 0)).toBe(true)
  await hostCommand(host, 'close')
  await db.execute(sql`update games set lock_at = now() where room_id = ${roomId}`)
  await hostCommand(host, 'revealAll')
  // Marked but not yet at results: the round still does not count on the screen.
  expect((await tv(screen)).display?.standings?.every((s) => s.total === 0)).toBe(true)
  await hostCommand(host, 'results')
  await hostCommand(host, 'next')
  const next = (await tv(screen)).display?.standings
  expect(next?.[0]).toMatchObject({ rank: 1, total: 1, roundPoints: 1 })
})
