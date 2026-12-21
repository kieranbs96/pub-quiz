import { expect, test } from 'vitest'
import type { Question } from '../../src/questions/editorial'
import { projectGame, type PlayState } from '../../src/play/view'

const now = new Date('2026-12-21T20:00:00Z')
const base = {
  category: 'Geography' as const,
  regionTags: ['uk'] as ['uk'],
  difficulty: 'easy' as const,
  explanation: 'SECRET-EXPLANATION',
  source: { publisher: 'SECRET-SOURCE', title: 't', url: 'https://example.org' },
  status: 'draft' as const,
  lastVerifiedAt: null,
}
const items: Question[] = [
  {
    ...base,
    id: 'g-001-001',
    type: 'free_text',
    prompt: 'Q1',
    answer: 'SECRET-1',
    acceptedAnswers: ['ALIAS'],
  },
  {
    ...base,
    id: 'g-001-002',
    type: 'multiple_choice',
    prompt: 'Q2',
    answer: 'B',
    options: ['A', 'B', 'C', 'D'],
  },
  {
    ...base,
    id: 'g-001-003',
    type: 'numerical',
    prompt: 'Q3',
    answer: 775,
    unit: 'metres',
    tolerance: 25,
  },
]
const state = (patch: Partial<PlayState> = {}): PlayState => ({
  now,
  hostRole: 'playing',
  role: 'player',
  categories: ['Geography', 'History'],
  game: {
    sequence: 1,
    id: 'game-1',
    status: 'playing',
    round: 0,
    counts: [3, 2],
    stage: 'answering',
    visible: 2,
    countdownEndsAt: new Date(now.getTime() + 20_000),
    lockAt: null,
    pausedAt: null,
    pausedRemainingMs: null,
    pauseReason: null,
  },
  items,
  entrant: { teamId: 't1', finishedRound: null },
  answers: [{ position: 0, value: 'mine', seq: 4 }],
  progress: [{ teamId: 't1', answered: 1, finished: false }],
  polling: 1,
  admissions: [],
  ...patch,
})

test('teams see only released prompts and their own answers, never keys or sources', () => {
  const view = projectGame(state())
  expect(view.questions.map((q) => q.prompt)).toEqual(['Q1', 'Q2'])
  expect(view.questions[1]).toEqual({
    position: 1,
    type: 'multiple_choice',
    prompt: 'Q2',
    options: ['A', 'B', 'C', 'D'],
  })
  expect(view.sheet).toEqual({ answers: [{ position: 0, value: 'mine', seq: 4 }], finished: false })
  expect(view).not.toHaveProperty('host')
  expect(JSON.stringify(view)).not.toMatch(/SECRET|ALIAS|775|"answer"/)
  expect(view).toMatchObject({
    round: 0,
    rounds: 2,
    category: 'Geography',
    count: 3,
    accepting: true,
  })
  expect(view.countdownEndsAt).toBe('2026-12-21T20:00:20.000Z')
})

test('numerical questions announce their unit and tolerance before answers are submitted', () => {
  const view = projectGame(state({ game: { ...state().game, visible: 3 } }))
  expect(view.questions[2]).toEqual({
    position: 2,
    type: 'numerical',
    prompt: 'Q3',
    unit: 'metres',
    tolerance: 25,
  })
})

test('a playing host gets counts and controls but no key; a quizmaster gets the key', () => {
  const playing = projectGame(state({ role: 'host' }))
  expect(playing.host).toEqual({
    progress: [{ teamId: 't1', answered: 1, finished: false }],
    polling: 1,
    admissions: [],
  })
  expect(JSON.stringify(playing)).not.toMatch(/SECRET|775/)
  const master = projectGame(
    state({ role: 'host', hostRole: 'quizmaster', entrant: null, answers: [] }),
  )
  expect(master.host?.key).toEqual([
    { position: 0, prompt: 'Q1', answer: 'SECRET-1' },
    { position: 1, prompt: 'Q2', answer: 'B' },
    { position: 2, prompt: 'Q3', answer: '775 metres (750–800)' },
  ])
  expect(master).not.toHaveProperty('sheet')
})

test('displays and unapproved late arrivals see positions only', () => {
  const display = projectGame(state({ role: 'display', entrant: null, answers: [] }))
  expect(display.questions).toEqual([])
  expect(display).not.toHaveProperty('sheet')
  expect(display).toMatchObject({ visible: 2, count: 3 })
  const waiting = projectGame(state({ entrant: null, answers: [] }))
  expect(waiting.questions).toEqual([])
  expect(waiting.waiting).toBe(true)
})

test('reports pauses, finalisation and finished games without accepting answers', () => {
  const paused = projectGame(
    state({ game: { ...state().game, pausedAt: now, pauseReason: 'host' } }),
  )
  expect(paused).toMatchObject({ paused: 'host', accepting: false })
  const finalising = projectGame(
    state({ game: { ...state().game, stage: 'finalising', lockAt: now } }),
  )
  expect(finalising).toMatchObject({
    stage: 'finalising',
    accepting: true,
    lockAt: now.toISOString(),
  })
  const done = projectGame(
    state({ game: { ...state().game, status: 'finished', stage: 'locked' } }),
  )
  expect(done).toMatchObject({ finished: true, accepting: false, questions: [] })
})
