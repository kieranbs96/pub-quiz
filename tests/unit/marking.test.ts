import { expect, test } from 'vitest'
import { markAnswer, normaliseText, typoDistance } from '../../src/play/marking'
import type { Question } from '../../src/questions/editorial'

const base = {
  category: 'Literature' as const,
  regionTags: ['uk'] as ['uk'],
  difficulty: 'easy' as const,
  explanation: 'x',
  source: { publisher: 'x', title: 'x', url: 'https://example.org' },
  status: 'draft' as const,
  lastVerifiedAt: null,
  id: 'lit-001-001',
  prompt: 'Who wrote Hamlet?',
}
const text = (answer: string, acceptedAnswers: string[] = []): Question => ({
  ...base,
  type: 'free_text',
  answer,
  acceptedAnswers,
})

test('normalises case, accents, punctuation, spacing, ampersands and a leading article', () => {
  expect(normaliseText('  The  Beatles! ')).toBe('beatles')
  expect(normaliseText('Pokémon')).toBe('pokemon')
  expect(normaliseText('Marks & Spencer')).toBe('marks and spencer')
  expect(normaliseText("O'Neill-Smith")).toBe('oneill smith')
  expect(normaliseText('A Tale of Two Cities')).toBe('tale of two cities')
})

test('counts a swapped pair of letters as one typo', () => {
  expect(typoDistance('shakespeare', 'shakepseare')).toBe(1)
  expect(typoDistance('dickens', 'dickens')).toBe(0)
  expect(typoDistance('abc', 'xyz')).toBe(3)
})

test('the agreed Shakespeare examples: exact, alias and one typo pass; two typos review; others fail', () => {
  const key = text('William Shakespeare', ['Shakespeare'])
  expect(markAnswer(key, 'william shakespeare', [])).toBe('correct')
  expect(markAnswer(key, 'Shakespeare', [])).toBe('correct')
  expect(markAnswer(key, 'William Shakespear', [])).toBe('correct')
  expect(markAnswer(key, 'Will Shakesphere', [])).toBe('review')
  expect(markAnswer(key, 'Charles Dickens', [])).toBe('incorrect')
  expect(markAnswer(key, '   ', [])).toBe('blank')
  expect(markAnswer(key, null, [])).toBe('blank')
})

test('short answers need an exact match; surname alone goes to review', () => {
  expect(markAnswer(text('Kent'), 'Kant', [])).toBe('incorrect')
  expect(markAnswer(text('Charles Darwin'), 'Darwin', [])).toBe('review')
  expect(markAnswer(text('Charles Darwin'), 'Darwen', [])).toBe('review')
})

test('answers with numbers must match exactly', () => {
  expect(markAnswer(text('Apollo 11'), 'Apollo 12', [])).toBe('incorrect')
  expect(markAnswer(text('Apollo 11'), 'apollo 11', [])).toBe('correct')
})

test('answers accepted by the host for this game count like listed alternatives', () => {
  expect(markAnswer(text('Ben Nevis'), 'Nevis', [])).toBe('review')
  expect(markAnswer(text('Ben Nevis'), 'Nevis', ['Nevis'])).toBe('correct')
})

test('choices, true/false and numerical ranges mark by value, not position', () => {
  const choice: Question = {
    ...base,
    type: 'multiple_choice',
    answer: 'B',
    options: ['A', 'B', 'C', 'D'],
  }
  expect(markAnswer(choice, 'B', [])).toBe('correct')
  expect(markAnswer(choice, 'A', [])).toBe('incorrect')
  const claim: Question = { ...base, type: 'true_false', prompt: 'True or false: x', answer: false }
  expect(markAnswer(claim, false, [])).toBe('correct')
  expect(markAnswer(claim, null, [])).toBe('blank')
  const range: Question = { ...base, type: 'numerical', answer: 775, unit: 'm', tolerance: 25 }
  expect([750, 800, 749, 801].map((v) => markAnswer(range, v, []))).toEqual([
    'correct',
    'correct',
    'incorrect',
    'incorrect',
  ])
  const exact: Question = { ...base, type: 'numerical', answer: 9, unit: 'countries', tolerance: 0 }
  expect(markAnswer(exact, 9, [])).toBe('correct')
  expect(markAnswer(exact, 9.5, [])).toBe('incorrect')
})

test('Roman numerals and numbered names must match exactly; typos are counted per word', () => {
  for (const [key, given] of [
    ['World War II', 'World War I'],
    ['George V', 'George VI'],
    ['Louis XIV', 'Louis XV'],
    ['Rocky III', 'Rocky II'],
    ['Mary II', 'Mary I'],
  ] as const)
    expect(markAnswer(text(key), given, []), `${given} for ${key}`).toBe('incorrect')
  expect(markAnswer(text('Louis XIV'), 'louis xiv', [])).toBe('correct')
  expect(markAnswer(text('Louis XIV'), 'Luois XIV', [])).toBe('correct')
  // Short words need an exact match even inside longer answers.
  expect(markAnswer(text('Red Sea'), 'Red Sun', [])).toBe('incorrect')
  expect(markAnswer(text('Red Sea'), 'Rod Sea', [])).toBe('incorrect')
  // A single typo across the whole answer, not one per word.
  expect(markAnswer(text('Charles Darwin'), 'Chalres Darwen', [])).toBe('review')
})

test('an extra accepted answer containing digits does not stop typo tolerance on other keys', () => {
  expect(markAnswer(text('William Shakespeare'), 'William Shakespear', ['Shakespeare 1564'])).toBe(
    'correct',
  )
  expect(markAnswer(text('William Shakespeare'), 'Shakespeare 1565', ['Shakespeare 1564'])).toBe(
    'incorrect',
  )
})

test('an answer that drops a numeral word goes to review rather than straight to incorrect', () => {
  expect(markAnswer(text('I, Robot'), 'Robot', [])).toBe('review')
  expect(markAnswer(text('World War II'), 'World War', [])).toBe('review')
  expect(markAnswer(text('World War II'), 'World War I', [])).toBe('incorrect')
})
