import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { QuizEditor } from '@/components/quiz-editor'
import { preset, type Setup } from '@/src/questions/setup'

function render(setup: Setup) {
  const onChange = vi.fn()
  const markup = renderToStaticMarkup(
    createElement(QuizEditor, { setup, onChange, availability: { Geography: 10, History: 6 } }),
  )
  expect(onChange).not.toHaveBeenCalled()
  return markup
}

test('shows the length controls first and reflects per-round overrides without guessing a global setting', () => {
  const setup = preset('rehearsal')
  const markup = render({
    ...setup,
    rounds: setup.rounds.map((round, index) =>
      index === 0 ? { ...round, difficulty: 'hard', count: 5 } : round,
    ),
  })
  expect(markup).toMatch(/<details[^>]* open=""/)
  expect(markup).toContain('Number of rounds')
  expect(markup).toContain('Questions per round')
  expect(markup).toContain('Overall difficulty')
  expect(markup.match(/Varies by round/g)).toHaveLength(2)
  expect(markup).toContain('Round 1 difficulty')
  expect(markup).toContain('Host mode')
  expect(markup).not.toContain('draft')
})

test('shows shared category demand and the all-category Pot Luck count without substituting questions', () => {
  const setup = preset('rehearsal')
  const markup = render({
    ...setup,
    rounds: setup.rounds.map((round) => ({ ...round, category: 'Geography' })),
  })
  expect(markup).toContain('Geography: 10 available, 20 requested')
  expect(markup).toContain('Choose a different category or fewer questions.')
  expect(markup).toContain('Pot Luck (16)')
  expect(markup).toContain('Sport (0)')
})

test('compares Pot Luck against the whole quiz because it shares the themed inventory', () => {
  const setup = preset('rehearsal')
  const markup = render({
    ...setup,
    rounds: setup.rounds.map((round, index) =>
      index === 0 ? { ...round, category: 'Pot Luck' } : round,
    ),
  })
  expect(markup).toContain('All categories: 16 available, 20 requested')
  expect(markup).toContain('Choose fewer rounds or questions.')
  expect(markup).toContain('Geography: 10 available, 10 requested')
})
