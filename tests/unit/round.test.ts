import { expect, test } from 'vitest'
import { computeRound, type RoundInput } from '../../src/play/round'
import type { Question } from '../../src/questions/editorial'

const now = new Date('2026-12-21T21:00:00Z')
const base = {
  category: 'History' as const,
  regionTags: ['uk'] as ['uk'],
  difficulty: 'easy' as const,
  explanation: 'Fact',
  source: { publisher: 'x', title: 'x', url: 'https://example.org' },
  status: 'draft' as const,
  lastVerifiedAt: null,
}
const bard: Question = {
  ...base,
  id: 'h-001-001',
  type: 'free_text',
  prompt: 'Who wrote Hamlet?',
  answer: 'William Shakespeare',
  acceptedAnswers: [],
}
const year: Question = {
  ...base,
  id: 'h-001-002',
  type: 'numerical',
  prompt: 'Year?',
  answer: 1066,
  unit: '',
  tolerance: 0,
}
const input = (patch: Partial<RoundInput> = {}): RoundInput => ({
  items: [
    { position: 0, question: bard, extras: [], voided: false, ballotClosesAt: null },
    { position: 1, question: year, extras: [], voided: false, ballotClosesAt: null },
  ],
  answers: [
    { teamId: 'a', position: 0, value: 'Shakespeare' },
    { teamId: 'b', position: 0, value: 'shakespeare' },
    { teamId: 'c', position: 0, value: 'Charles Dickens' },
    { teamId: 'a', position: 1, value: 1066 },
    { teamId: 'host', position: 0, value: 'Shakspear' },
  ],
  rulings: [],
  votes: [],
  voters: [],
  entrants: ['a', 'b', 'c', 'host'],
  hostTeam: 'host',
  now,
  ...patch,
})

test('identical uncertain submissions from other teams form one anonymous review group', () => {
  const round = computeRound(input())
  expect(round.reviews).toEqual([
    { position: 0, group: 'shakespeare', submission: 'Shakespeare', count: 2 },
  ])
  expect(JSON.stringify(round.reviews)).not.toMatch(/"a"|"b"|teamId/)
  expect(round.marks.c?.[0]).toBe('incorrect')
  expect(round.marks.a?.[1]).toBe('correct')
  expect(round.marks.b?.[1]).toBe('blank')
  expect(round.pending).toBe(true)
})

test('host rulings settle the group; the playing host’s own review goes to a ballot instead', () => {
  const ruled = computeRound(
    input({
      rulings: [
        { teamId: 'a', position: 0, correct: true },
        { teamId: 'b', position: 0, correct: true },
      ],
    }),
  )
  expect(ruled.reviews).toEqual([])
  expect(ruled.marks.a?.[0]).toBe('correct')
  expect(ruled.marks.host?.[0]).toBe('pending')
  expect(ruled.ballots).toEqual([
    {
      position: 0,
      submission: 'Shakspear',
      closesAt: null,
      eligible: 3,
      yes: 0,
      no: 0,
      outcome: 'pending',
      voters: ['a', 'b', 'c'],
      extensions: 0,
    },
  ])
})

test('Q91: the ballot decides by votes cast, and a tie keeps the automatic result', () => {
  const closesAt = new Date(now.getTime() - 1)
  const settled = (votes: [string, boolean][]) =>
    computeRound(
      input({
        items: [
          { position: 0, question: bard, extras: [], voided: false, ballotClosesAt: closesAt },
        ],
        votes: votes.map(([voterTeamId, accept]) => ({ position: 0, voterTeamId, accept })),
        voters: ['a', 'b', 'c'].map((teamId) => ({ position: 0, teamId })),
        rulings: [
          { teamId: 'a', position: 0, correct: true },
          { teamId: 'b', position: 0, correct: true },
        ],
      }),
    )
  expect(
    settled([
      ['a', true],
      ['b', true],
      ['c', false],
    ]).marks.host?.[0],
  ).toBe('correct')
  expect(
    settled([
      ['a', true],
      ['b', false],
    ]).marks.host?.[0],
  ).toBe('incorrect')
  expect(settled([]).marks.host?.[0]).toBe('incorrect')
  expect(settled([]).pending).toBe(false)
})

test('a solo playing host gets the automatic result, never a self-ruling', () => {
  const solo = computeRound(
    input({ entrants: ['host'], answers: [{ teamId: 'host', position: 0, value: 'Shakspear' }] }),
  )
  expect(solo.marks.host?.[0]).toBe('incorrect')
  expect(solo.ballots[0]).toMatchObject({ eligible: 0, outcome: 'incorrect' })
  expect(solo.pending).toBe(false)
})

test('answers the host accepts count for others but never change the host’s own mark', () => {
  const extras = computeRound(
    input({
      items: [
        {
          position: 0,
          question: bard,
          extras: ['Shakspear', 'Shakespeare'],
          voided: false,
          ballotClosesAt: null,
        },
      ],
    }),
  )
  expect(extras.marks.a?.[0]).toBe('correct')
  expect(extras.marks.host?.[0]).toBe('pending')
})

test('voids score nothing and drop out of the percentage; percentages count teams that answered', () => {
  const round = computeRound(
    input({
      items: [
        { position: 0, question: bard, extras: [], voided: true, ballotClosesAt: null },
        { position: 1, question: year, extras: [], voided: false, ballotClosesAt: null },
      ],
    }),
  )
  expect(round.marks.a?.[0]).toBe('void')
  expect(round.percent[0]).toBeNull()
  // Four teams answered something this round; one got 1066 right.
  expect(round.percent[1]).toBe(25)
  expect(round.pending).toBe(false)
})

test('Q94: only the voters recorded at opening count, whoever joins or leaves later', () => {
  const closesAt = new Date(now.getTime() - 1)
  const round = computeRound(
    input({
      items: [{ position: 0, question: bard, extras: [], voided: false, ballotClosesAt: closesAt }],
      entrants: ['a', 'host', 'late'],
      voters: [
        { position: 0, teamId: 'a' },
        { position: 0, teamId: 'gone' },
      ],
      votes: [
        { position: 0, voterTeamId: 'a', accept: true },
        { position: 0, voterTeamId: 'gone', accept: false },
        { position: 0, voterTeamId: 'late', accept: true },
      ],
    }),
  )
  expect(round.ballots[0]).toMatchObject({ eligible: 2, yes: 1, no: 1, outcome: 'incorrect' })
})

test('a stored ballot result is final, and host rulings apply only to uncertain answers', () => {
  const round = computeRound(
    input({
      items: [
        {
          position: 0,
          question: bard,
          extras: ['Charles Dickens'],
          voided: false,
          ballotClosesAt: null,
        },
      ],
      rulings: [
        { teamId: 'host', position: 0, correct: true },
        { teamId: 'c', position: 0, correct: false },
      ],
    }),
  )
  expect(round.marks.host?.[0]).toBe('correct')
  expect(round.marks.c?.[0]).toBe('correct')
})
