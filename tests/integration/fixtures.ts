import { randomBytes } from 'node:crypto'
import { inArray, sql } from 'drizzle-orm'
import { assertDevelopment } from '../../src/access/development'
import { sessions } from '../../src/access/schema'
import { database } from '../../src/database'
import type { Question } from '../../src/questions/editorial'
import type { Plan } from '../../src/questions/plan'
import { preparations } from '../../src/questions/plan-schema'
import { preset } from '../../src/questions/setup'
import { randomIdentity } from '../../src/rooms/identity'
import { codeLeases, rooms } from '../../src/rooms/schema'
import { createRoom, join } from '../../src/rooms/store'

// Real PostgreSQL on the approved development branch only. Synthetic data, removed afterwards.
assertDevelopment(process.env)
export const db = database()
const sessionIds: string[] = []
const roomIds: string[] = []
const base = {
  category: 'Geography' as const,
  regionTags: ['uk'] as ['uk'],
  difficulty: 'easy' as const,
  explanation: 'Fixture',
  source: { publisher: 'Fixture', title: 'Fixture', url: 'https://example.org' },
  status: 'draft' as const,
  lastVerifiedAt: null,
}
export const fixture = (n: number, text = 'A'): Question[] => [
  {
    ...base,
    id: `fixture-00${n}-001`,
    type: 'free_text',
    prompt: `Free ${n}`,
    answer: text,
    acceptedAnswers: [],
  },
  {
    ...base,
    id: `fixture-00${n}-002`,
    type: 'multiple_choice',
    prompt: `Choice ${n}`,
    answer: 'B',
    options: ['A', 'B', 'C', 'D'],
  },
  {
    ...base,
    id: `fixture-00${n}-003`,
    type: 'numerical',
    prompt: `Number ${n}`,
    answer: 7,
    unit: 'things',
    tolerance: 0,
  },
]
const setup = {
  ...preset('rehearsal'),
  rounds: preset('rehearsal').rounds.map((r) => ({ ...r, count: 5 })),
}
export const plan: Plan = {
  setup,
  rows: [fixture(1), fixture(2).slice(0, 2)],
  exposed: [],
  history: [],
}

export async function guest() {
  const [row] = await db
    .insert(sessions)
    .values({ digest: randomBytes(32).toString('hex'), expiresAt: sql`now() + interval '1 hour'` })
    .returning({ id: sessions.id })
  sessionIds.push(row!.id)
  return row!.id
}

// A room with a playing host and the given number of player teams, joined by code.
export async function room({ players = 1, using = plan }: { players?: number; using?: Plan } = {}) {
  const host = await guest()
  await db.insert(preparations).values({ owner: host, snapshot: using })
  const made = await createRoom(host, randomIdentity())
  if ('error' in made) throw new Error(made.error)
  roomIds.push(made.roomId)
  const [{ code }] = (
    await db.execute<{ code: string }>(sql`select code from rooms where id = ${made.roomId}`)
  ).rows as [{ code: string }]
  const teams: string[] = []
  for (let i = 0; i < players; i++) {
    const player = await guest()
    await join(
      player,
      { code },
      { as: 'team', team: { ...randomIdentity(), name: `Players ${i}` } },
    )
    teams.push(player)
  }
  return { host, player: teams[0]!, players: teams, code, roomId: made.roomId }
}

export const game = async (roomId: string) =>
  (
    await db.execute(
      sql`select * from games where room_id = ${roomId} order by sequence desc limit 1`,
    )
  ).rows[0] as Record<string, unknown>

export async function cleanup() {
  if (roomIds.length) {
    await db.delete(codeLeases).where(inArray(codeLeases.roomId, roomIds))
    await db.delete(rooms).where(inArray(rooms.id, roomIds))
  }
  if (sessionIds.length) await db.delete(sessions).where(inArray(sessions.id, sessionIds))
}
