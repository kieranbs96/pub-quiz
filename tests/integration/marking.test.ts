import { sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { extendBallot, override, reserveJoker, rule, vote } from '../../src/play/marking-store'
import { admit, hostCommand, saveAnswer, startGame } from '../../src/play/store'
import { randomIdentity } from '../../src/rooms/identity'
import { change, join, readLobby } from '../../src/rooms/store'
import { cleanup, db, fixture, game, guest, plan, room } from './fixtures'

afterAll(cleanup)
const bard = { ...plan, rows: [fixture(1, 'William Shakespeare'), fixture(2, 'Jane Austen')] }
let seq = 1
const say = (session: string, position: number, value: unknown, round = 0) =>
  saveAnswer(session, { round, position, value, seq: seq++ })
const lock = (roomId: string) =>
  db.execute(sql`update games set lock_at = now() where room_id = ${roomId}`)
const hostView = async (host: string) => (await readLobby(host))!.state.play!
const scores = async (host: string) =>
  Object.fromEntries((await hostView(host)).marking!.scores.map((s) => [s.teamId, s.total]))
const teamOf = async (session: string) => (await readLobby(session))!.state.me.teamId!

async function playRound(answers: [string, string][], players = 3) {
  const made = await room({ players, using: bard })
  await startGame(made.host)
  await hostCommand(made.host, 'present')
  for (const [who, text] of answers)
    await say(who === 'host' ? made.host : made.players[Number(who)]!, 0, text)
  await hostCommand(made.host, 'close')
  await lock(made.roomId)
  return made
}

test('uncertain answers are grouped anonymously, ruled once per group, and gate the results', async () => {
  const { host, players } = await playRound([
    ['0', 'Shakespeare'],
    ['1', 'shakespeare'],
    ['2', 'Charles Dickens'],
    ['host', 'Shakspear'],
  ])
  expect(await hostCommand(host, 'reveal')).toHaveProperty('revision')
  const review = (await hostView(host)).marking!.outcome
  expect(review.reviews).toEqual([
    { position: 0, group: 'shakespeare', submission: 'Shakespeare', count: 2 },
  ])
  expect(await hostCommand(host, 'results')).toEqual({ error: 'pending' })
  expect(await rule(players[0]!, 0, 'shakespeare', true)).toEqual({ error: 'forbidden' })
  // The host cannot rule on their own answer, even by naming its group.
  expect(await rule(host, 0, 'shakspear', true)).toEqual({ error: 'missing' })
  expect(await rule(host, 0, 'shakespeare', true)).toHaveProperty('revision')
  expect(await rule(host, 0, 'shakespeare', true)).toHaveProperty('revision')
  // The playing host's own uncertain answer goes to the other teams.
  expect(await vote(host, 0, true)).toEqual({ error: 'forbidden' })
  expect(await vote(players[0]!, 0, false)).toHaveProperty('revision')
  expect(await vote(players[0]!, 0, true)).toHaveProperty('revision')
  expect(await vote(players[1]!, 0, true)).toHaveProperty('revision')
  expect(await hostCommand(host, 'results')).toEqual({ error: 'pending' })
  expect(await vote(players[2]!, 0, false)).toHaveProperty('revision')
  expect(await hostCommand(host, 'results')).toHaveProperty('revision')
  const totals = await scores(host)
  expect(Object.values(totals).sort()).toEqual([0, 1, 1, 1])
  expect(totals[await teamOf(players[2]!)]).toBe(0)
  // Once results are showing the ballot is over.
  expect(await vote(players[2]!, 0, true)).toEqual({ error: 'stage' })
})

test('accepting an answer or voiding a question recalculates without compounding', async () => {
  const { host, players } = await playRound([
    ['0', 'William Shakespeare'],
    ['1', 'Christopher Marlowe'],
    ['host', 'Christopher Marlowe'],
  ])
  await hostCommand(host, 'revealAll')
  expect(await override(host, 0, { accept: 'Christopher Marlowe' })).toHaveProperty('revision')
  expect(await override(host, 0, { accept: 'christopher  marlowe' })).toHaveProperty('revision')
  const after = await scores(host)
  expect(after[await teamOf(players[1]!)]).toBe(0) // not yet at results: round not counted
  await hostCommand(host, 'results')
  const counted = await scores(host)
  expect(counted[await teamOf(players[0]!)]).toBe(1)
  expect(counted[await teamOf(players[1]!)]).toBe(1)
  // Accepted answers never change the playing host's own mark (Q91).
  expect(counted[await teamOf(host)]).toBe(0)
  expect(await override(host, 0, { voided: true })).toEqual({ error: 'stage' })
})

test('a voided question scores nothing for anyone, however often it is applied', async () => {
  const { host, players } = await playRound([
    ['0', 'William Shakespeare'],
    ['1', 'William Shakespeare'],
  ])
  await hostCommand(host, 'revealAll')
  expect(await override(players[0]!, 0, { voided: true })).toEqual({ error: 'forbidden' })
  await override(host, 0, { voided: true })
  await override(host, 0, { voided: true })
  await hostCommand(host, 'results')
  expect(Object.values(await scores(host))).toEqual([0, 0, 0, 0])
})

test('Q91: ties keep the automatic result; a solo host is marked automatically', async () => {
  const tied = await playRound(
    [
      ['0', 'Jane'],
      ['host', 'Shakspear'],
    ],
    2,
  )
  await hostCommand(tied.host, 'revealAll')
  const before = (await game(tied.roomId)) as { id: string }
  const [{ closes }] = (
    await db.execute<{ closes: string }>(
      sql`select ballot_closes_at as closes from game_items where game_id = ${before.id} and round = 0 and position = 0`,
    )
  ).rows as [{ closes: string }]
  expect(await extendBallot(tied.players[0]!, 0)).toEqual({ error: 'forbidden' })
  expect(await extendBallot(tied.host, 0)).toHaveProperty('revision')
  const [{ later }] = (
    await db.execute<{ later: string }>(
      sql`select ballot_closes_at as later from game_items where game_id = ${before.id} and round = 0 and position = 0`,
    )
  ).rows as [{ later: string }]
  expect(new Date(later).getTime()).toBeGreaterThan(new Date(closes).getTime())
  await vote(tied.players[0]!, 0, true)
  await vote(tied.players[1]!, 0, false)
  expect(await hostCommand(tied.host, 'results')).toHaveProperty('revision')
  expect((await scores(tied.host))[await teamOf(tied.host)]).toBe(0)

  const solo = await playRound([['host', 'Shakspear']], 0)
  await hostCommand(solo.host, 'revealAll')
  expect(await hostCommand(solo.host, 'results')).toHaveProperty('revision')
})

test('Q92: jokers are private, lock when their round starts and apply to the final round', async () => {
  const { host, players, roomId } = await room({ players: 2, using: bard })
  await startGame(host)
  expect(await reserveJoker(host, 1)).toHaveProperty('revision')
  expect(await reserveJoker(players[0]!, 0)).toHaveProperty('revision')
  expect(await reserveJoker(players[0]!, 1)).toHaveProperty('revision')
  expect(await reserveJoker(players[0]!, 0)).toHaveProperty('revision')
  expect(await reserveJoker(players[0]!, 7)).toEqual({ error: 'stage' })
  await hostCommand(host, 'present')
  expect(await reserveJoker(players[0]!, 1)).toEqual({ error: 'stage' })
  expect(await reserveJoker(players[0]!, null)).toEqual({ error: 'stage' })
  for (const [who, position, value] of [
    [players[0]!, 0, 'William Shakespeare'],
    [players[1]!, 0, 'William Shakespeare'],
    [host, 0, 'William Shakespeare'],
  ] as const)
    await say(who, position, value)
  await hostCommand(host, 'close')
  await lock(roomId)
  await hostCommand(host, 'revealAll')
  await hostCommand(host, 'results')
  const round0 = await scores(host)
  expect(round0[await teamOf(players[0]!)]).toBe(2)
  expect(round0[await teamOf(players[1]!)]).toBe(1)
  await hostCommand(host, 'next')
  await hostCommand(host, 'present')
  await say(players[1]!, 0, 'Jane Austen', 1)
  await say(host, 0, 'Jane Austen', 1)
  await hostCommand(host, 'close')
  await lock(roomId)
  await hostCommand(host, 'revealAll')
  await hostCommand(host, 'results')
  const final = await scores(host)
  // players[1] never chose: its joker was applied to the final round automatically.
  expect(final[await teamOf(players[1]!)]).toBe(3)
  expect(final[await teamOf(host)]).toBe(3)
  expect(final[await teamOf(players[0]!)]).toBe(2)
})

test('Q49: an early finish with an unused joker removes every bonus; discarding drops the round', async () => {
  const { host, players, roomId } = await room({ players: 1, using: bard })
  await startGame(host)
  await reserveJoker(players[0]!, 0)
  await hostCommand(host, 'present')
  await say(players[0]!, 0, 'William Shakespeare')
  await hostCommand(host, 'close')
  await lock(roomId)
  await hostCommand(host, 'revealAll')
  await hostCommand(host, 'results')
  await hostCommand(host, 'next')
  await hostCommand(host, 'present')
  await say(players[0]!, 0, 'Jane Austen', 1)
  expect(await hostCommand(host, 'end', { discard: true })).toHaveProperty('revision')
  expect(await game(roomId)).toMatchObject({ status: 'finished', discarded: 1, scored_last: 0 })
  // The host's joker was never played on a scored round, so nobody keeps a bonus.
  expect((await scores(host))[await teamOf(players[0]!)]).toBe(1)
})

test('Q91/Q94: ballot voters are fixed at opening; removals, admissions and voids cannot sway it', async () => {
  const made = await playRound(
    [
      ['0', 'Jane'],
      ['1', 'Jane'],
      ['host', 'Shakspear'],
    ],
    2,
  )
  const { host, players, code } = made
  await hostCommand(host, 'revealAll')
  await vote(players[0]!, 0, true)
  // A team admitted after the ballot opened cannot vote on it.
  const late = await guest()
  await join(late, { code }, { as: 'team', team: { ...randomIdentity(), name: 'Late voters' } })
  const pending = (await readLobby(host))!.state.play!.admissions[0]!
  await admit(host, pending.teamId, true)
  expect(await vote(late, 0, true)).toEqual({ error: 'forbidden' })
  // The host cannot void their way out of the ballot.
  expect(await override(host, 0, { voided: true })).toEqual({ error: 'ballot' })
  await vote(players[1]!, 0, false)
  // Tied 1–1: removing the rejecting team must not flip the result.
  await change(host, { action: 'remove', teamId: await teamOf(players[1]!) })
  expect(await hostCommand(host, 'results')).toHaveProperty('revision')
  expect((await scores(host))[await teamOf(host)]).toBe(0)
  // Extensions are limited, so a ballot cannot be held open indefinitely.
})

test('a solo host’s ballot stays automatic even if a team is admitted afterwards', async () => {
  const solo = await playRound([['host', 'Shakspear']], 0)
  await hostCommand(solo.host, 'revealAll')
  const late = await guest()
  await join(
    late,
    { code: solo.code },
    { as: 'team', team: { ...randomIdentity(), name: 'Friends' } },
  )
  const pending = (await readLobby(solo.host))!.state.play!.admissions[0]!
  await admit(solo.host, pending.teamId, true)
  expect(await vote(late, 0, true)).toEqual({ error: 'forbidden' })
  expect(await hostCommand(solo.host, 'results')).toHaveProperty('revision')
  expect((await scores(solo.host))[await teamOf(solo.host)]).toBe(0)
})

test('a ballot can be extended at most three times', async () => {
  const { host } = await playRound(
    [
      ['0', 'Jane'],
      ['host', 'Shakspear'],
    ],
    1,
  )
  await hostCommand(host, 'revealAll')
  for (let i = 0; i < 3; i++) expect(await extendBallot(host, 0)).toHaveProperty('revision')
  expect(await extendBallot(host, 0)).toEqual({ error: 'extension' })
})

test('accepting an answer after rejecting its group corrects those teams', async () => {
  const { host, players } = await playRound([
    ['0', 'Shakespeare'],
    ['1', 'Shakespeare'],
  ])
  await hostCommand(host, 'revealAll')
  await rule(host, 0, 'shakespeare', false)
  await override(host, 0, { accept: 'Shakespeare' })
  await hostCommand(host, 'results')
  expect((await scores(host))[await teamOf(players[0]!)]).toBe(1)
})

test('discarding is refused once a round’s results are published', async () => {
  const { host, roomId } = await playRound([['0', 'William Shakespeare']])
  await hostCommand(host, 'revealAll')
  await hostCommand(host, 'results')
  expect(await hostCommand(host, 'end', { discard: true })).toHaveProperty('revision')
  expect(await game(roomId)).toMatchObject({ status: 'finished', discarded: null, scored_last: 0 })
})
