import type { Question } from '../questions/editorial'
import type { AnswerValue } from './view'

export const answerLength = 200
const maxMagnitude = 1e15

// Validate a submission against the frozen item's type. Null or blank clears the answer.
export function normaliseAnswer(
  type: Question['type'],
  options: readonly string[],
  value: unknown,
): { value: AnswerValue } | { error: 'invalid' } {
  if (value === null) return { value: null }
  switch (type) {
    case 'free_text': {
      if (typeof value !== 'string') break
      const text = value.normalize('NFC').replace(/\s+/gu, ' ').trim()
      if ([...text].length > answerLength) break
      return { value: text || null }
    }
    case 'multiple_choice':
      if (typeof value === 'string' && options.includes(value)) return { value }
      break
    case 'true_false':
      if (typeof value === 'boolean') return { value }
      break
    case 'numerical':
      if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < maxMagnitude)
        return { value }
      break
  }
  return { error: 'invalid' }
}
