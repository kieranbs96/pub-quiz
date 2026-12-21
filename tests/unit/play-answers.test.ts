import { expect, test } from 'vitest'
import { normaliseAnswer } from '../../src/play/answers'

test('each type accepts only its own shape; blanks clear the answer', () => {
  expect(normaliseAnswer('free_text', [], '  Ben   Nevis ')).toEqual({ value: 'Ben Nevis' })
  expect(normaliseAnswer('free_text', [], '   ')).toEqual({ value: null })
  expect(normaliseAnswer('free_text', [], 'x'.repeat(201))).toEqual({ error: 'invalid' })
  expect(normaliseAnswer('free_text', [], 4)).toEqual({ error: 'invalid' })
  expect(normaliseAnswer('multiple_choice', ['A', 'B'], 'B')).toEqual({ value: 'B' })
  expect(normaliseAnswer('multiple_choice', ['A', 'B'], 'Z')).toEqual({ error: 'invalid' })
  expect(normaliseAnswer('true_false', [], false)).toEqual({ value: false })
  expect(normaliseAnswer('true_false', [], 'false')).toEqual({ error: 'invalid' })
  expect(normaliseAnswer('numerical', [], 775.5)).toEqual({ value: 775.5 })
  expect(normaliseAnswer('numerical', [], Number.POSITIVE_INFINITY)).toEqual({ error: 'invalid' })
  expect(normaliseAnswer('numerical', [], 1e16)).toEqual({ error: 'invalid' })
  for (const type of ['free_text', 'multiple_choice', 'true_false', 'numerical'] as const)
    expect(normaliseAnswer(type, ['A'], null)).toEqual({ value: null })
})
