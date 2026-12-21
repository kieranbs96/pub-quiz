import type { Question } from '../questions/editorial'
import { acceptsAnswers, type Game } from './rules'

export type Answer = { position: number; value: AnswerValue; seq: number }
export type AnswerValue = string | number | boolean | null
export type Progress = { teamId: string; answered: number; finished: boolean }
export type Admission = { teamId: string; name: string; emoji: string; colour: string }
export type PlayState = {
  now: Date
  hostRole: 'playing' | 'quizmaster'
  role: 'host' | 'player' | 'display'
  categories: string[]
  game: Game & { sequence: number; id: string }
  // All items of the current round, in position order. Filtered here, never by the caller.
  items: Question[]
  entrant: { teamId: string; finishedRound: number | null } | null
  answers: Answer[]
  progress: Progress[]
  polling: number
  admissions: Admission[]
}

// Public fields only: no answer, aliases, explanation, source or identifier.
function publicItem(question: Question, position: number) {
  const { type, prompt } = question
  if (question.type === 'multiple_choice')
    return { position, type, prompt, options: question.options }
  if (question.type === 'numerical')
    return { position, type, prompt, unit: question.unit, tolerance: question.tolerance }
  return { position, type, prompt }
}

export function describeKey(question: Question) {
  if (question.type === 'true_false') return question.answer ? 'True' : 'False'
  if (question.type !== 'numerical') return question.answer
  const { answer, unit, tolerance } = question
  const range = tolerance ? ` (${answer - tolerance}–${answer + tolerance})` : ''
  return `${answer} ${unit}${range}`
}

const iso = (date: Date | null) => date?.toISOString() ?? null

export function projectGame(state: PlayState) {
  const { game, role, entrant } = state
  const finished = game.status === 'finished'
  const competing = !!entrant
  const showPrompts =
    !finished && (competing || (role === 'host' && state.hostRole === 'quizmaster'))
  const questions = showPrompts
    ? state.items.slice(0, game.visible).map((q, position) => publicItem(q, position))
    : []
  const host =
    role === 'host'
      ? {
          progress: state.progress,
          polling: state.polling,
          admissions: state.admissions,
          ...(state.hostRole === 'quizmaster' && !finished
            ? {
                key: state.items.map((q, position) => ({
                  position,
                  prompt: q.prompt,
                  answer: describeKey(q),
                })),
              }
            : {}),
        }
      : undefined
  return {
    id: game.id,
    sequence: game.sequence,
    round: game.round,
    rounds: game.counts.length,
    category: state.categories[game.round] ?? '',
    count: game.counts[game.round] ?? 0,
    stage: game.stage,
    visible: game.visible,
    paused: game.pausedAt ? game.pauseReason : null,
    countdownEndsAt: iso(game.countdownEndsAt),
    lockAt: iso(game.lockAt),
    now: state.now.toISOString(),
    accepting: competing && acceptsAnswers(game),
    finished,
    waiting: role === 'player' && !competing,
    questions,
    ...(entrant && !finished
      ? { sheet: { answers: state.answers, finished: entrant.finishedRound === game.round } }
      : {}),
    ...(host ? { host } : {}),
  }
}
export type GameView = ReturnType<typeof projectGame>
