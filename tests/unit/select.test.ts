import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { categories, summarise, type Question } from '../../src/questions/editorial'
import { selectRounds } from '../../src/questions/select'
import { preset, type Setup } from '../../src/questions/setup'

type Round = Setup['rounds'][number]
const geography: Round = { category: 'Geography', difficulty: 'mixed', count: 5, locked: false }
const potLuck: Round = { ...geography, category: 'Pot Luck' }
const setup = (...rounds: Round[]): Setup => ({ ...preset('classic'), rounds })

function batch(
  count: number,
  category: Question['category'] = 'Geography',
  difficulty: Question['difficulty'] = 'easy',
  type: Question['type'] = 'free_text',
): Question[] {
  return Array.from({ length: count }, (_, i): Question => {
    const id = `${category}-${difficulty}-${type}-${i}`
    const base = {
      id,
      category,
      difficulty,
      prompt: `Prompt ${id}`,
      explanation: 'Explanation',
      status: 'verified' as const,
      lastVerifiedAt: '2025-01-01',
      regionTags: ['uk'] as ['uk'],
      source: { publisher: 'Publisher', title: 'Reference', url: 'https://example.org' },
    }
    switch (type) {
      case 'multiple_choice':
        return { ...base, type, options: ['A', 'B', 'C', 'D'], answer: 'A' }
      case 'numerical':
        return { ...base, type, answer: 1, unit: 'metres', tolerance: 0 }
      case 'true_false':
        return { ...base, type, answer: true }
      case 'free_text':
        return { ...base, type, answer: 'A', acceptedAnswers: [] }
    }
  })
}

function select(...args: Parameters<typeof selectRounds>) {
  const selection = selectRounds(...args)
  if ('error' in selection) throw Error(selection.error)
  return selection
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
})
afterEach(() => vi.restoreAllMocks())

test('a two-round draft rehearsal cannot draw verified items or make drafts playable in Classic', () => {
  const drafts = categories
    .slice(0, 2)
    .flatMap((category) => batch(10, category))
    .map((q) => ({ ...q, status: 'draft' as const, lastVerifiedAt: null }))
  const bank = [...drafts, ...batch(10, 'Geography', 'hard')]
  const result = select(bank, preset('rehearsal'))
  expect(result.rounds.map((r) => r.length)).toEqual([10, 10])
  expect(result.rounds.flat().every((q) => q.status === 'draft')).toBe(true)
  expect(selectRounds(bank, preset('classic'))).toHaveProperty('error')
  expect(selectRounds(drafts, setup(geography))).toHaveProperty('error')
})

test('verified Classic fills five distinct rounds and meets both targets despite competing formats', () => {
  const bank = categories
    .slice(0, 5)
    .flatMap((category) => [
      ...batch(8, category, 'easy'),
      ...batch(5, category, 'medium'),
      ...batch(3, category, 'easy', 'multiple_choice'),
      ...batch(1, category, 'hard', 'true_false'),
      ...batch(1, category, 'hard', 'numerical'),
    ])
  const { rounds, reused } = select(bank, preset('classic'))
  expect(reused).toBe(0)
  expect(rounds).toHaveLength(5)
  expect(new Set(rounds.flat().map((q) => q.id)).size).toBe(50)
  rounds.forEach((round, index) => {
    expect(round.every((q) => q.category === categories[index])).toBe(true)
    expect(summarise(round)).toMatchObject({
      difficulty: { easy: 3, medium: 5, hard: 2 },
      types: { free_text: 5, multiple_choice: 3, true_false: 1, numerical: 1 },
    })
  })
})

test('rematches across intersecting topic and difficulty restrictions rather than failing greedily', () => {
  const bank = [...batch(5), ...batch(5, 'Geography', 'hard'), ...batch(5, 'History', 'hard')]
  const quiz = setup({ ...potLuck, difficulty: 'hard' }, geography, {
    ...geography,
    difficulty: 'easy',
    locked: true,
  })
  const { rounds } = select(bank, quiz)
  expect(rounds.map((round) => round.map((q) => `${q.category} ${q.difficulty}`))).toEqual([
    Array(5).fill('History hard'),
    Array(5).fill('Geography hard'),
    Array(5).fill('Geography easy'),
  ])
})

test('finds an unseen reassignment even when both competing rounds can use history', () => {
  const bank = [...batch(5), ...batch(5, 'Geography', 'hard'), ...batch(5, 'History')]
  const history = batch(5, 'History').map((q) => q.id)
  const result = select(bank, setup(geography, { ...potLuck, difficulty: 'easy' }), history)
  expect(result.reused).toBe(0)
  expect(result.rounds.flat().every((q) => q.category === 'Geography')).toBe(true)
})

test('prioritises unseen then oldest last play over distribution, ignoring unknown IDs', () => {
  const unseen = batch(3)
  const [recent, oldest, next] = batch(3, 'Geography', 'hard', 'multiple_choice')
  const history = [recent!.id, oldest!.id, 'absent', next!.id, recent!.id]
  const { rounds, reused } = select([...unseen, recent!, oldest!, next!], setup(geography), history)
  expect(reused).toBe(2)
  expect(new Set(rounds.flat())).toEqual(new Set([...unseen, oldest, next]))
})

test('rejects a shared shortage including duplicate IDs rather than changing the requested rounds', () => {
  const bank = batch(9)
  const result = selectRounds([...bank, ...bank], setup(geography, geography))
  expect(result).toEqual({ error: expect.stringMatching(/Geography/i) })
})

test('explains the shortfall and offers achievable changes without exposing content', () => {
  const bank = [...batch(8, 'Literature', 'hard'), ...batch(7, 'Literature', 'medium')]
  const result = selectRounds(
    bank,
    setup({ ...geography, category: 'Literature', difficulty: 'hard', count: 15 }),
  )
  expect(result).toEqual({ error: expect.stringMatching(/Literature/) })
  if ('error' in result) {
    expect(result.error).toContain('8')
    expect(result.error).toContain('15')
    expect(result.error).toMatch(/mixed/i)
    expect(result.error).not.toContain('Prompt')
  }
})

test('only suggests a shorter length that still leaves enough for later rounds', () => {
  const result = selectRounds(batch(14), setup({ ...geography, count: 15 }, geography))
  expect(result).toEqual({ error: expect.stringMatching(/shorten this round to 9\b/i) })
})

test('suggests Pot Luck when enough questions exist outside the selected category', () => {
  const result = selectRounds(batch(5, 'Music'), setup(geography))
  expect(result).toEqual({ error: expect.stringMatching(/Pot Luck/i) })
})

test('does not advise reducing round count for a single round with an empty pool', () => {
  const result = selectRounds([], setup(geography))
  expect(result).toEqual({ error: expect.stringMatching(/verified/i) })
  if ('error' in result) expect(result.error).not.toMatch(/fewer rounds/i)
})

test('Traditional never substitutes a multiple choice or true/false item', () => {
  const written = [...batch(4), ...batch(1, 'Geography', 'medium', 'numerical')]
  const others = [
    ...batch(5, 'Geography', 'easy', 'multiple_choice'),
    ...batch(5, 'Geography', 'easy', 'true_false'),
  ]
  const quiz = { ...setup(geography), mix: 'traditional' as const }
  expect(new Set(select([...others, ...written], quiz).rounds.flat())).toEqual(new Set(written))
  expect(selectRounds([...others, ...written.slice(1)], quiz)).toEqual({
    error: expect.stringMatching(/Classic instead of Traditional/i),
  })
})

test('Traditional can still target Mixed without requiring either written format', () => {
  const bank = [
    ...batch(10),
    ...batch(10, 'Geography', 'medium'),
    ...batch(10, 'Geography', 'hard'),
  ]
  const quiz = { ...setup({ ...geography, count: 10 }), mix: 'traditional' as const }
  const { difficulty } = summarise(select(bank, quiz).rounds.flat())
  expect(difficulty).toEqual({ easy: 3, medium: 5, hard: 2 })
})

test('Casual favours choices and true/false but still fills from a sparse bank', () => {
  const bank = [
    ...batch(10),
    ...batch(3, 'Geography', 'easy', 'multiple_choice'),
    ...batch(2, 'Geography', 'easy', 'true_false'),
  ]
  const quiz = { ...setup(geography), mix: 'casual' as const }
  expect(
    select(bank, quiz)
      .rounds.flat()
      .filter((q) => q.type !== 'free_text').length,
  ).toBeGreaterThan(2)
  expect(select(batch(5), quiz).rounds.flat()).toHaveLength(5)
})

test('Pot Luck favours variety and randomises without modifying the bank, setup or history', () => {
  const bank = [...batch(20), ...batch(1, 'Music')]
  const quiz = setup(potLuck)
  const history: string[] = []
  const original = structuredClone({ bank, quiz, history })
  const first = select(bank, quiz, history)
  vi.mocked(Math.random).mockReturnValue(0.95)
  const second = select(bank, quiz, history)
  for (const selection of [first, second])
    expect(new Set(selection.rounds.flat().map((q) => q.category)).size).toBe(2)
  expect(first).not.toEqual(second)
  expect({ bank, quiz, history }).toEqual(original)
})
