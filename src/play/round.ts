import type { Question } from '../questions/editorial'
import { markAnswer, normaliseText, type AutoMark } from './marking'
import { finalMark, tallyBallot, type Mark } from './scoring'
import type { AnswerValue } from './view'

export type RoundInput = {
  items: {
    position: number
    question: Question
    extras: string[]
    voided: boolean
    ballotClosesAt: Date | null
    extensions?: number
  }[]
  answers: { teamId: string; position: number; value: AnswerValue }[]
  rulings: { teamId: string; position: number; correct: boolean }[]
  votes: { position: number; voterTeamId: string; accept: boolean }[]
  // Q94: eligible voters recorded when each ballot opened.
  voters: { position: number; teamId: string }[]
  entrants: string[]
  // The playing host's team, whose uncertain answers go to the other teams' ballot (Q91).
  hostTeam: string | null
  now: Date
}
export type Ballot = {
  position: number
  submission: string
  closesAt: Date | null
  eligible: number
  yes: number
  no: number
  outcome: 'pending' | 'correct' | 'incorrect'
  // Who may vote (fixed at opening) and how often the host has extended it.
  voters: string[]
  extensions: number
}
export const maxExtensions = 3
export type Review = { position: number; group: string; submission: string; count: number }

const percentOf = (part: number, whole: number) => Math.round((part / whole) * 100)

function hostBallot(
  input: RoundInput,
  item: RoundInput['items'][number],
  value: AnswerValue,
): Ballot {
  // Before it opens, only "nobody could vote" settles it; once open, the recorded voters decide.
  const opened = !!item.ballotClosesAt
  const voters = new Set(
    opened
      ? input.voters.filter((v) => v.position === item.position).map((v) => v.teamId)
      : input.entrants.filter((t) => t !== input.hostTeam),
  )
  const cast = input.votes.filter((v) => v.position === item.position && voters.has(v.voterTeamId))
  const yes = cast.filter((v) => v.accept).length
  const eligible = voters.size
  const closed = !!item.ballotClosesAt && input.now >= item.ballotClosesAt
  return {
    position: item.position,
    submission: String(value),
    closesAt: item.ballotClosesAt,
    eligible,
    yes,
    no: cast.length - yes,
    // Without an opened ballot (not yet revealed) nothing is settled unless nobody can vote.
    voters: [...voters],
    extensions: item.extensions ?? 0,
    outcome:
      eligible === 0 || item.ballotClosesAt
        ? tallyBallot(
            cast.map((v) => v.accept),
            { eligible, closed },
          )
        : 'pending',
  }
}

// Marks are derived from answers and decisions every time: nothing is incremented or stored.
export function computeRound(input: RoundInput) {
  const marks: Record<string, Record<number, Mark>> = {}
  const groups = new Map<string, Review>()
  const ballots: Ballot[] = []
  const percent: Record<number, number | null> = {}
  const answered = new Set(input.answers.map((a) => a.teamId))
  for (const item of input.items) {
    let correct = 0
    for (const teamId of input.entrants) {
      const value =
        input.answers.find((a) => a.teamId === teamId && a.position === item.position)?.value ??
        null
      const own = teamId === input.hostTeam
      // Game-only accepted answers never change the playing host's own mark (Q91).
      const auto: AutoMark = markAnswer(item.question, value, own ? [] : item.extras)
      let mark: Mark
      const ruling = input.rulings.find((r) => r.teamId === teamId && r.position === item.position)
      if (own && auto === 'review' && !item.voided) {
        const ballot = hostBallot(input, item, value)
        ballots.push(ballot)
        // Once results were shown the ballot's outcome is stored and final.
        const decided = ruling ? (ruling.correct ? 'correct' : 'incorrect') : ballot.outcome
        mark = decided === 'pending' ? 'pending' : decided
      } else {
        // A host ruling settles only an uncertain answer; an accepted extra answer still counts.
        const applies = !own && ruling && auto === 'review'
        mark = finalMark(auto, {
          voided: item.voided,
          ...(applies ? { ruling: ruling.correct } : {}),
        })
        if (mark === 'pending' && typeof value === 'string') {
          const group = normaliseText(value)
          const key = `${item.position}:${group}`
          const existing = groups.get(key)
          groups.set(
            key,
            existing
              ? { ...existing, count: existing.count + 1 }
              : { position: item.position, group, submission: value, count: 1 },
          )
        }
      }
      if (mark === 'correct') correct++
      marks[teamId] = { ...marks[teamId], [item.position]: mark }
    }
    percent[item.position] =
      item.voided || !answered.size ? null : percentOf(correct, answered.size)
  }
  const pending = Object.values(marks).some((row) => Object.values(row).includes('pending'))
  const voided = input.items.filter((i) => i.voided).map((i) => i.position)
  return { marks, reviews: [...groups.values()], ballots, percent, pending, voided }
}
export type RoundOutcome = ReturnType<typeof computeRound>
