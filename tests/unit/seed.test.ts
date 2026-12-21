import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Question } from '../../src/questions/editorial'
import { activeQuestions, questionRevisions } from '../../src/questions/schema'
import { loadPool, seedBank } from '../../src/questions/seed'

// Exercise Drizzle's real SQL generation and response mapping without contacting Neon.
const { query, transaction } = vi.hoisted(() => ({
  query: vi.fn(),
  transaction: vi.fn((calls: Promise<unknown>[]) => Promise.all(calls)),
}))
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query, transaction }) }))
const db = drizzle(neon('postgresql://test.invalid/db'))
const draft: Question = {
  id: 'geography-001-001',
  status: 'draft',
  lastVerifiedAt: null,
  category: 'Geography',
  regionTags: ['international'],
  difficulty: 'easy',
  type: 'free_text',
  prompt: 'What is the capital of Italy?',
  answer: 'Rome',
  acceptedAnswers: [],
  explanation: 'Rome is in Lazio.',
  source: { publisher: 'Publisher', title: 'Test', url: 'https://example.org/italy' },
}
const verified: Question = {
  ...draft,
  id: 'geography-001-002',
  prompt: 'What is the capital of Spain?',
  answer: 'Madrid',
  explanation: 'Madrid is in Spain.',
  status: 'verified',
  lastVerifiedAt: '2020-01-01',
}

beforeEach(() => query.mockResolvedValue({ rows: [] }))
afterEach(() => vi.clearAllMocks())

test.each([
  ['.', /approved development endpoint/i],
  ['tests', /content[\\/]drafts/i],
] as const)(
  'questions --seed refuses an unapproved endpoint or missing input in %s',
  (cwd, reason) => {
    const run = spawnSync(
      process.execPath,
      ['--import', 'tsx', resolve('scripts/questions.ts'), '--seed'],
      {
        cwd,
        encoding: 'utf8',
        env: { NODE_ENV: 'test', NEON_BRANCH: 'unapproved', DATABASE_URL: '' },
      },
    )
    expect(run.status).toBe(1)
    expect(run.stderr).toMatch(reason)
  },
)

test('activeQuestions has one pointer per ID and cannot reference another question’s revision', () => {
  const revisions = getTableConfig(questionRevisions)
  const active = getTableConfig(activeQuestions)
  const key = ['id', 'revision']
  expect(revisions.primaryKeys[0]?.columns.map((column) => column.name)).toEqual(key)
  expect(activeQuestions.id.primary).toBe(true)
  const pointer = active.foreignKeys[0]?.reference()
  expect(pointer?.foreignTable).toBe(questionRevisions)
  expect(pointer?.columns.map((column) => column.name)).toEqual(key)
  expect(pointer?.foreignColumns.map((column) => column.name)).toEqual(key)
  expect(activeQuestions.status.enumValues).toEqual(['draft', 'verified'])
})

test('seedBank atomically inserts immutable revisions, switches pointers and retires only absent IDs', async () => {
  await seedBank(db, [draft, verified])

  expect(transaction).toHaveBeenCalledOnce()
  expect(transaction.mock.calls[0]?.[0]).toHaveLength(4)
  const [lock, insert, activate, retire] = query.mock.calls
  expect(lock?.[0]).toContain('lock table "active_questions"')
  expect(insert?.[0]).toMatch(/insert into "question_revisions" .*on conflict .*do nothing/)
  expect(insert?.[0]).not.toContain(draft.answer)
  expect(activate?.[0]).toMatch(
    /insert into "active_questions" .*on conflict .*do update set .*where /,
  )
  expect(activate?.[1]).toEqual([
    draft.id,
    insert?.[1][1],
    'draft',
    verified.id,
    insert?.[1][4],
    'verified',
  ])
  expect(retire?.[0]).toMatch(/delete from "active_questions" where .*not in/)
  expect(retire?.[1]).toEqual([draft.id, verified.id])
})

test('seedBank reuses an unchanged revision but records answer edits and promotion under the same ID', async () => {
  async function seed(row: Question) {
    query.mockClear()
    await seedBank(db, [row])
    const params = query.mock.calls.find(([sql]) =>
      sql.includes('insert into "question_revisions"'),
    )?.[1]
    expect(params[0]).toBe(draft.id)
    expect(params[1]).toMatch(/^[a-f0-9]{64}$/)
    expect(JSON.parse(params[2])).toEqual(row)
    return params[1]
  }
  const revision = await seed(draft)
  const { prompt, ...rest } = draft
  expect(await seed({ prompt, ...rest })).toBe(revision)
  expect(await seed({ ...draft, answer: 'Roma' })).not.toBe(revision)
  expect(await seed({ ...draft, status: 'verified', lastVerifiedAt: '2020-01-01' })).not.toBe(
    revision,
  )
})

test('seedBank rejects an empty bank before any write and propagates transaction failures', async () => {
  await expect(seedBank(db, [])).rejects.toThrow(/empty/i)
  expect(query).not.toHaveBeenCalled()
  transaction.mockRejectedValueOnce(new Error('transaction failed'))
  await expect(seedBank(db, [draft])).rejects.toThrow('transaction failed')
})

test.each([draft, verified])(
  'loadPool selects only current $status revisions by ID and revision',
  async (row) => {
    query.mockResolvedValueOnce({ rows: [[row.id, row]] })
    await expect(loadPool(db, row.status)).resolves.toEqual([row])
    const [statement, params] = query.mock.calls[0]!
    expect(statement).toContain('inner join "question_revisions"')
    expect(statement).toContain('"active_questions"."id" = "question_revisions"."id"')
    expect(statement).toContain('"active_questions"."revision" = "question_revisions"."revision"')
    expect(statement).toContain('where "active_questions"."status" = $1')
    expect(params).toEqual([row.status])
  },
)

test('loadPool never substitutes drafts when no verified records exist', async () => {
  await expect(loadPool(db, 'verified')).resolves.toEqual([])
  expect(query).toHaveBeenCalledOnce()
})

test.each([
  [draft.id, draft],
  [draft.id, verified],
  [verified.id, { ...verified, answer: '' }],
  [verified.id, { ...verified, lastVerifiedAt: null }],
])(
  'loadPool rejects a wrong status, ID or invalid question without exposing the payload',
  async (id, payload) => {
    query.mockResolvedValueOnce({ rows: [[id, payload]] })
    await expect(loadPool(db, 'verified')).rejects.toThrow('Invalid question revision')
  },
)
