import { expect, test } from 'vitest'
import { planQuiz, projectPlan, type Plan } from '../../src/questions/plan'
import { preset } from '../../src/questions/setup'
import { type Question } from '../../src/questions/editorial'

const bank: Question[] = Array.from({ length: 22 }, (_, index) => ({
  id: `item-001-${String(index + 1).padStart(3, '0')}`,
  category: index % 2 ? 'Geography' : 'General Knowledge',
  type: 'free_text',
  difficulty: 'easy',
  regionTags: ['uk'],
  answer: 'Classified',
  acceptedAnswers: [],
  prompt: `Private ${index}`,
  explanation: 'No spoilers',
  status: 'draft',
  lastVerifiedAt: null,
  source: { url: 'https://example.org/', title: 'Example', publisher: 'Publisher' },
}))
const setup = preset('rehearsal')
function assertPlan(result: Plan | { error: string }) {
  if ('error' in result) throw Error(result.error)
  return result
}

test('draft rehearsal never affects verified availability and exposes only counts to a playing host', () => {
  const current = assertPlan(planQuiz({ action: 'prepare', setup, history: [] }, bank))
  const view = projectPlan(current)
  expect(view.rounds).toHaveLength(2)
  expect(view.rounds[0]?.difficulty).toEqual({ easy: 10 })
  expect(JSON.stringify(view)).not.toMatch(/Classified|Private|item-001|No spoilers/)
  expect(
    planQuiz({ action: 'prepare', setup: { ...setup, pool: 'verified' }, history: [] }, bank),
  ).toHaveProperty('error')
  expect(planQuiz({ action: 'replace', round: 0, item: 0 }, bank, current)).toHaveProperty('error')
})

test('dedicated preview and replacement remember exposure and prevent switching back to the same answers', () => {
  const current = assertPlan(
    planQuiz({ action: 'prepare', setup: { ...setup, role: 'quizmaster' }, history: [] }, bank),
  )
  const original = projectPlan(current).rounds[0]?.questions?.[0]
  expect(original?.answer).toBe('Classified')
  const replaced = assertPlan(planQuiz({ action: 'replace', round: 0, item: 0 }, bank, current))
  expect(projectPlan(replaced).rounds[0]?.questions?.[0]?.prompt).not.toBe(original?.prompt)
  expect(replaced.exposed).toHaveLength(21)
  expect(planQuiz({ action: 'prepare', setup, history: [] }, bank, replaced)).toHaveProperty(
    'error',
  )
  expect(planQuiz({ action: 'replace', round: 0, item: 0 }, bank, replaced)).toHaveProperty('error')
})

test('regeneration preserves other rounds; missing plans and invalid slots are rejected', () => {
  const current = assertPlan(planQuiz({ action: 'prepare', setup, history: [] }, bank))
  const next = assertPlan(planQuiz({ action: 'regenerate', round: 0 }, bank, current))
  expect(next.rows[1]).toEqual(current.rows[1])
  expect(new Set(next.rows.flat().map((q) => q.id))).toHaveLength(20)
  expect(planQuiz({ action: 'regenerate', round: 1 }, bank)).toHaveProperty('error')
  expect(planQuiz({ action: 'regenerate', round: 8 }, bank, current)).toHaveProperty('error')
})
