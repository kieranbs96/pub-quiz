import { expect, test } from 'vitest'
import { parseBank, question, summarise } from '../../src/questions/editorial'

const base = {
  category: 'Geography',
  id: 'geography-001-001',
  prompt: 'Which city is the capital of France?',
  type: 'free_text',
  answer: 'Paris',
  regionTags: ['international'],
  difficulty: 'easy',
  status: 'draft',
  lastVerifiedAt: null,
  explanation: 'Paris is on the Seine.',
  source: { publisher: 'Publisher', title: 'Page title', url: 'https://example.org/paris' },
}
const draft = { ...base, acceptedAnswers: [] }
const batch = (data: unknown) => ({
  file: 'geography-001.json',
  stage: 'draft' as const,
  json: JSON.stringify(data),
})

test('accepts four text formats and reports inventory separately from approved records', () => {
  const rows = [
    draft,
    {
      ...base,
      id: 'geography-001-002',
      type: 'multiple_choice',
      prompt: 'Which is French?',
      options: ['Paris', 'Rome', 'Tokyo', 'Leeds'],
    },
    {
      ...base,
      id: 'geography-001-003',
      type: 'true_false',
      prompt: 'True or false: Paris is in Italy.',
      answer: false,
    },
    {
      ...base,
      id: 'geography-001-004',
      type: 'numerical',
      prompt: 'How many?',
      answer: 0,
      unit: 'cities',
      tolerance: 0,
    },
  ]
  const result = parseBank([batch(rows)])
  expect(result.errors).toEqual([])
  expect(result.records).toHaveLength(4)
  expect(summarise(result.records)).toMatchObject({
    draft: 4,
    verified: 0,
    types: { numerical: 1, true_false: 1 },
  })
})

test.each([
  { answer: '  ' },
  { id: 'wrong' },
  { type: 'unknown' },
  { acceptedAnswers: [' paris '] },
  { acceptedAnswers: ['Alias', 'ALIAS'] },
  { category: 'Other' },
  { regionTags: ['usa'] },
  { source: { ...draft.source, url: 'http://example.org' } },
  { lastVerifiedAt: '2020-01-01' },
  { status: 'verified' },
  { type: 'true_false', answer: 'false' },
  { extra: 1 },
])('rejects invalid draft %j', (patch) => {
  expect(question.safeParse({ ...draft, ...patch }).success).toBe(false)
})

test('detects key mismatch, equivalent choices, negative tolerances and string numbers', () => {
  const mc = { ...base, type: 'multiple_choice', options: ['Rome', 'Paris', 'Leeds', 'Paris '] }
  const numeric = { ...base, type: 'numerical', unit: 'years', answer: 2, tolerance: -1 }
  for (const row of [
    mc,
    { ...mc, options: ['Rome', 'Leeds', 'Athens', 'Oslo'] },
    numeric,
    { ...numeric, answer: '2', tolerance: 0 },
  ]) {
    expect(question.safeParse(row).success).toBe(false)
  }
})

test('reports malformed files, duplicate IDs and equivalent prompts with filenames', () => {
  const { errors } = parseBank([
    { ...batch([]), json: '{' },
    batch({}),
    batch([]),
    batch([draft, { ...draft, prompt: ' WHICH city is the capital of France! ' }]),
    batch([{ ...draft, difficulty: 'bad' }]),
  ])
  expect(errors.join(' ')).toMatch(/duplicate ID/i)
  expect(errors.join(' ')).toMatch(/duplicate prompt/i)
  expect(errors.join(' ')).toContain('difficulty')
  expect(errors.every((message) => message.includes('geography-001.json'))).toBe(true)
  expect(errors.length).toBeGreaterThanOrEqual(6)
})

test('requires manual promotion, a real review date and the right stage', () => {
  const verified = { ...draft, status: 'verified', lastVerifiedAt: '2025-01-01' }
  expect(parseBank([batch([verified])]).errors).toHaveLength(1)
  expect(parseBank([{ ...batch([verified]), stage: 'verified' }]).records).toHaveLength(1)
  expect(question.safeParse({ ...verified, lastVerifiedAt: '2025-02-30' }).success).toBe(false)
  expect(question.safeParse({ ...verified, lastVerifiedAt: '9999-01-01' }).success).toBe(false)
})
