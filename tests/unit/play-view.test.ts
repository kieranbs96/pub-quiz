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
  leaderboard: 'round',
  game: {
    sequence: 1,
    id: 'game-1',
    version: 1,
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
    revealed: 0,
    scoredLast: 1,
    discarded: null,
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
    review: null,
    jokers: [],
    scores: null,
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

const marking = (
  patch: Partial<NonNullable<PlayState['marking']>> = {},
): NonNullable<PlayState['marking']> => ({
  jokersEnabled: true,
  jokers: [
    { teamId: 't1', reserved: 1 },
    { teamId: 'host', reserved: null },
  ],
  myVotes: [],
  hostTeam: 'host',
  outcome: {
    marks: { t1: { 0: 'correct', 1: 'pending', 2: 'blank' }, host: { 0: 'pending' } },
    reviews: [{ position: 1, group: 'b', submission: 'B?', count: 2 }],
    ballots: [
      {
        position: 0,
        submission: 'HOST-ANSWER',
        closesAt: new Date(now.getTime() + 30_000),
        eligible: 1,
        yes: 0,
        no: 0,
        outcome: 'pending',
        voters: ['t1'],
        extensions: 3,
      },
    ],
    percent: { 0: 50, 1: null, 2: 0 },
    pending: true,
    voided: [],
  },
  scores: [
    { teamId: 't1', total: 7, rounds: [{ round: 0, base: 2, bonus: 2, total: 4, joker: true }] },
    { teamId: 'host', total: 3, rounds: [] },
  ],
  ...patch,
})
const revealing = (patch: Partial<PlayState> = {}) =>
  state({
    game: { ...state().game, stage: 'locked', visible: 3, revealed: 2, countdownEndsAt: null },
    marking: marking(),
    ...patch,
  })

test('teams see revealed keys, facts, percentages and only their own marks', () => {
  const view = projectGame(revealing())
  expect(view.reveals).toEqual([
    {
      position: 0,
      prompt: 'Q1',
      answer: 'SECRET-1',
      fact: 'SECRET-EXPLANATION',
      percent: 50,
      provisional: true,
      mark: 'correct',
    },
    {
      position: 1,
      prompt: 'Q2',
      answer: 'B',
      fact: 'SECRET-EXPLANATION',
      percent: null,
      provisional: true,
      mark: 'pending',
    },
  ])
  expect(JSON.stringify(view)).not.toMatch(/775|"host"|reviews|"group"|teamId/)
  expect(view.score).toBeNull()
})

test('only eligible voters see the host’s ballot, with the submission but no team identity', () => {
  const view = projectGame(revealing())
  expect(view.ballots).toEqual([
    {
      position: 0,
      prompt: 'Q1',
      answer: 'SECRET-1',
      submission: 'HOST-ANSWER',
      closesAt: new Date(now.getTime() + 30_000).toISOString(),
      vote: null,
    },
  ])
  const hostTeam = projectGame(
    revealing({ role: 'host', entrant: { teamId: 'host', finishedRound: null } }),
  )
  expect(hostTeam.ballots).toEqual([])
  expect(JSON.stringify(hostTeam.reveals)).not.toContain('"mark":"correct"')
})

test('the host gets review groups and ballot progress but never other teams’ joker choices', () => {
  const view = projectGame(
    revealing({ role: 'host', entrant: { teamId: 'host', finishedRound: null } }),
  )
  expect(view.host?.review).toEqual({
    groups: [{ position: 1, prompt: 'Q2', answer: 'B', submission: 'B?', group: 'b', count: 2 }],
    ballots: [
      {
        position: 0,
        voted: 0,
        eligible: 1,
        closesAt: new Date(now.getTime() + 30_000).toISOString(),
        open: true,
        extendable: false,
      },
    ],
    pending: true,
    voided: [],
  })
  expect(view.host?.jokers).toEqual([
    { teamId: 't1', decided: true },
    { teamId: 'host', decided: false },
  ])
  expect(JSON.stringify(view.host)).not.toMatch(/reserved|"1"/)
  expect(view.host?.scores).toBeNull()
})

test('round results show a team its own score and the host everyone’s', () => {
  const results = { ...state().game, stage: 'results' as const, visible: 3, revealed: 3 }
  const team = projectGame(revealing({ game: results }))
  expect(team.score).toEqual({
    round: { round: 0, base: 2, bonus: 2, total: 4, joker: true },
    total: 7,
  })
  const host = projectGame(revealing({ game: results, role: 'host', entrant: null }))
  expect(host.host?.scores).toHaveLength(2)
})

test('teams choose a joker round privately while jokers are enabled', () => {
  const view = projectGame(
    state({ game: { ...state().game, stage: 'intro', visible: 0 }, marking: marking() }),
  )
  expect(view.joker).toEqual({
    reserved: 1,
    applied: null,
    options: [
      { round: 0, category: 'Geography' },
      { round: 1, category: 'History' },
    ],
  })
  expect(projectGame(state({ marking: marking({ jokersEnabled: false }) })).joker).toBeNull()
})

test('teams admitted after a ballot opened do not see it', () => {
  const late = projectGame(revealing({ entrant: { teamId: 'late', finishedRound: null } }))
  expect(late.ballots).toEqual([])
})

const scored = (patch: Partial<NonNullable<PlayState['marking']>> = {}) =>
  marking({
    scores: [
      { teamId: 't1', total: 7, rounds: [{ round: 0, base: 2, bonus: 2, total: 4, joker: true }] },
      { teamId: 't2', total: 7, rounds: [{ round: 0, base: 3, bonus: 0, total: 3, joker: false }] },
      {
        teamId: 'host',
        total: 3,
        rounds: [{ round: 0, base: 1, bonus: 0, total: 1, joker: false }],
      },
    ],
    ...patch,
  })
const tv = (patch: Partial<PlayState> = {}) =>
  projectGame(state({ role: 'display', entrant: null, answers: [], marking: scored(), ...patch }))

test('the display shows only the latest released question, never answers or other data', () => {
  const view = tv()
  expect(view.display).toEqual({
    current: { position: 1, type: 'multiple_choice', prompt: 'Q2', options: ['A', 'B', 'C', 'D'] },
    reveals: [],
    nextChange: null,
    standings: null,
  })
  expect(view).not.toHaveProperty('sheet')
  expect(view).not.toHaveProperty('host')
  expect(view.ballots).toEqual([])
  expect(view.reveals.every((r) => !('mark' in r))).toBe(true)
  expect(JSON.stringify(view)).not.toMatch(/SECRET|ALIAS|775|"t1"|teamId/)
})

test('after a reveal the display shows that answer, with no team marks', () => {
  const view = tv({
    game: { ...state().game, stage: 'locked', visible: 3, revealed: 2, countdownEndsAt: null },
  })
  expect(view.display?.current).toBeNull()
  expect(view.display?.reveals.map((r) => r.prompt)).toEqual(['Q1', 'Q2'])
  expect(view.display?.reveals.at(-1)).toEqual({
    position: 1,
    prompt: 'Q2',
    answer: 'B',
    fact: 'SECRET-EXPLANATION',
    percent: null,
    provisional: true,
  })
  // Revealed answers are public; marks never reach the screen.
  expect(JSON.stringify(view.display)).not.toMatch(/"mark"/)
})

test('standings follow the leaderboard setting and share ranks on equal totals', () => {
  const results = { ...state().game, stage: 'results' as const, visible: 3, revealed: 3 }
  const standings = tv({ game: results }).display?.standings
  expect(standings).toEqual([
    { teamId: 't1', rank: 1, total: 7, roundPoints: 4, joker: true },
    { teamId: 't2', rank: 1, total: 7, roundPoints: 3, joker: false },
    { teamId: 'host', rank: 3, total: 3, roundPoints: 1, joker: false },
  ])
  expect(tv({ game: results, leaderboard: 'final' }).display?.standings).toBeNull()
  const finished = { ...results, status: 'finished' as const }
  expect(tv({ game: finished, leaderboard: 'final' }).display?.standings).toHaveLength(3)
  // Always visible: during a round only completed rounds count, and joker use stays secret.
  const live = tv({ game: { ...state().game, round: 1 }, leaderboard: 'always' }).display
  expect(live?.standings?.[0]).toMatchObject({ roundPoints: 4, joker: true })
  expect(tv({ leaderboard: 'always' }).display?.standings?.[0]).toMatchObject({
    roundPoints: null,
    joker: false,
  })
})

test('after an early finish the final table shows the last scored round', () => {
  const ended = {
    ...state().game,
    round: 1,
    stage: 'answering' as const,
    status: 'finished' as const,
    scoredLast: 0,
    discarded: 1,
  }
  expect(tv({ game: ended }).display?.standings?.[0]).toMatchObject({ roundPoints: 4, joker: true })
})

test('the display learns when an open ballot closes, without learning anything else about it', () => {
  const view = tv({
    game: { ...state().game, stage: 'locked', visible: 3, revealed: 1, countdownEndsAt: null },
  })
  expect(view.display?.nextChange).toBe(new Date(now.getTime() + 30_000).toISOString())
  expect(JSON.stringify(view.display)).not.toMatch(/HOST-ANSWER|voters|"yes"/)
})

const finished = {
  ...state().game,
  status: 'finished' as const,
  stage: 'results' as const,
  visible: 3,
  revealed: 3,
}
const tiebreakQuestion = {
  ...base,
  id: 'g-001-009',
  type: 'numerical' as const,
  prompt: 'How tall?',
  answer: 775,
  unit: 'metres',
  tolerance: 0,
}
const finaleState = (
  patch: Partial<NonNullable<PlayState['finale']>> = {},
): NonNullable<PlayState['finale']> => ({
  stage: 'tiebreak',
  step: 0,
  winners: null,
  shared: false,
  tiebreak: {
    number: 1,
    question: tiebreakQuestion,
    contenders: ['t1', 't2'],
    closesAt: new Date(now.getTime() + 30_000),
    guesses: { t2: 700 },
    resolved: false,
  },
  last: null,
  ...patch,
})

test('tie-break guesses stay hidden until resolved; contenders guess once', () => {
  const view = projectGame(state({ game: finished, marking: scored(), finale: finaleState() }))
  expect(view.finale?.tiebreak).toEqual({
    number: 1,
    prompt: 'How tall?',
    unit: 'metres',
    contenders: ['t1', 't2'],
    closesAt: new Date(now.getTime() + 30_000).toISOString(),
    answered: 1,
    canGuess: true,
    guess: null,
  })
  expect(JSON.stringify(view.finale)).not.toMatch(/700|775/)
  const t2 = projectGame(
    state({
      game: finished,
      marking: scored(),
      entrant: { teamId: 't2', finishedRound: null },
      finale: finaleState(),
    }),
  )
  expect(t2.finale?.tiebreak).toMatchObject({ canGuess: false, guess: 700 })
})

test('a resolved tie-break shows the answer and every guess', () => {
  const view = projectGame(
    state({
      game: finished,
      marking: scored(),
      finale: finaleState({
        tiebreak: null,
        last: {
          number: 1,
          answer: 775,
          unit: 'metres',
          guesses: [
            { teamId: 't1', value: 780 },
            { teamId: 't2', value: 700 },
          ],
          outcome: 'winner',
        },
      }),
    }),
  )
  expect(view.finale?.last).toEqual({
    number: 1,
    answer: 775,
    unit: 'metres',
    guesses: [
      { teamId: 't1', value: 780, distance: 5 },
      { teamId: 't2', value: 700, distance: 75 },
    ],
    outcome: 'winner',
  })
})

test('the ceremony reveals places from last to first and names winners only at the top', () => {
  const ceremony = (step: number) =>
    projectGame(
      state({
        game: finished,
        role: 'display',
        entrant: null,
        marking: scored(),
        finale: finaleState({
          stage: step >= 3 ? 'done' : 'ceremony',
          step,
          winners: ['t2'],
          tiebreak: null,
        }),
      }),
    ).finale
  expect(ceremony(1)).toMatchObject({
    revealed: [{ teamId: 'host', rank: 3, total: 3 }],
    winners: null,
    podium: null,
  })
  expect(ceremony(2)?.revealed.map((p) => p.teamId)).toEqual(['t1', 'host'])
  expect(ceremony(2)?.winners).toBeNull()
  const done = ceremony(3)
  expect(done?.winners).toEqual(['t2'])
  expect(done?.revealed.map((p) => [p.teamId, p.rank])).toEqual([
    ['t2', 1],
    ['t1', 2],
    ['host', 3],
  ])
  expect(done?.podium?.map((p) => p.teamId)).toEqual(['t2', 't1', 'host'])
})

test('phones see the same standings as the TV, with movement', () => {
  const results = { ...state().game, stage: 'results' as const, visible: 3, revealed: 3 }
  const phone = projectGame(state({ game: results, marking: scored() }))
  const screen = tv({ game: results })
  expect(phone.standings?.map((s) => s.total)).toEqual(
    screen.display?.standings?.map((s) => s.total),
  )
  expect(phone.standings?.[0]).toHaveProperty('movement')
})

test('Q98: joint winners appear together, and standings stay hidden until the ceremony ends', () => {
  const places = [
    { teamId: 't1', rank: 1, total: 7 },
    { teamId: 't2', rank: 1, total: 7 },
    { teamId: 'host', rank: 3, total: 3 },
  ]
  const at = (step: number) =>
    projectGame(
      state({
        game: finished,
        marking: scored(),
        finale: finaleState({
          stage: step >= 2 ? 'done' : 'ceremony',
          step,
          winners: ['t1', 't2'],
          shared: true,
          tiebreak: null,
          places,
        }),
      }),
    )
  expect(at(1).finale).toMatchObject({
    revealed: [{ teamId: 'host' }],
    winners: null,
    remaining: 1,
    joint: true,
  })
  expect(at(1).standings).toBeNull()
  expect(at(2).finale?.revealed.map((p) => p.teamId)).toEqual(['t1', 't2', 'host'])
  expect(at(2).finale?.winners).toEqual(['t1', 't2'])
  expect(at(2).standings).not.toBeNull()
})
