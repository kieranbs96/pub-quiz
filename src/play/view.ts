import type { Question } from '../questions/editorial'
import { acceptsAnswers, type Game } from './rules'
import { maxExtensions, type RoundOutcome } from './round'
import { finalPlaces, withMovement } from './finale'
import { canReserve, jokerRound, type TeamScore } from './scoring'

export type Answer = { position: number; value: AnswerValue; seq: number }
export type AnswerValue = string | number | boolean | null
export type Progress = { teamId: string; answered: number; finished: boolean }
export type Admission = { teamId: string; name: string; emoji: string; colour: string }
export type PlayState = {
  now: Date
  hostRole: 'playing' | 'quizmaster'
  role: 'host' | 'player' | 'display'
  categories: string[]
  // When standings are public: after each round (default), only at the end, or always.
  leaderboard: 'round' | 'final' | 'always'
  game: Game & { sequence: number; id: string; version: number }
  // All items of the current round, in position order. Filtered here, never by the caller.
  items: Question[]
  entrant: { teamId: string; finishedRound: number | null } | null
  answers: Answer[]
  progress: Progress[]
  polling: number
  admissions: Admission[]
  // After the last round: tie-breaks and the ceremony (Q96–Q99).
  finale?: {
    stage: 'tiebreak' | 'ceremony' | 'done'
    step: number
    winners: string[] | null
    shared: boolean
    // Frozen when the ceremony starts; null during a tie-break.
    places?: { teamId: string; rank: number; total: number }[] | null
    tiebreak: {
      number: number
      question: Question
      contenders: string[]
      closesAt: Date
      guesses: Record<string, number>
      resolved: boolean
    } | null
    last: {
      number: number
      answer: number
      unit: string
      guesses: { teamId: string; value: number }[]
      outcome: 'winner' | 'tie' | 'repeat'
    } | null
  } | null
  // Marking state for the current round; absent before any round has locked.
  marking?: {
    outcome: RoundOutcome
    scores: TeamScore[]
    jokers: { teamId: string; reserved: number | null }[]
    jokersEnabled: boolean
    myVotes: { position: number; accept: boolean }[]
    hostTeam: string | null
  } | null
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
const progress = (game: Game) => ({
  round: game.round,
  visible: game.visible,
  plannedLast: game.counts.length - 1,
  scoredLast: game.scoredLast,
  discarded: game.discarded,
})

// Revealed answers: public once revealed; each team sees only its own mark.
function reveals(state: PlayState) {
  const { game, marking, entrant } = state
  if (!marking || (game.stage !== 'locked' && game.stage !== 'results')) return []
  return state.items.slice(0, game.revealed).map((q, position) => ({
    position,
    prompt: q.prompt,
    answer: describeKey(q),
    fact: q.explanation,
    percent: marking.outcome.percent[position] ?? null,
    // While any mark on this question is unresolved, the percentage is not final.
    provisional: Object.values(marking.outcome.marks).some((row) => row[position] === 'pending'),
    ...(entrant ? { mark: marking.outcome.marks[entrant.teamId]?.[position] ?? 'blank' } : {}),
  }))
}

// Open ballots on the playing host's own answers, for the other teams only (Q91).
function ballots(state: PlayState) {
  const { marking, entrant, now, game } = state
  if (!marking || !entrant || entrant.teamId === marking.hostTeam) return []
  // Only teams recorded when the ballot opened may vote (Q94).
  const mine = (b: { voters: string[] }) => b.voters.includes(entrant.teamId)
  return marking.outcome.ballots
    .filter(
      (b) =>
        mine(b) &&
        b.position < game.revealed &&
        b.outcome === 'pending' &&
        b.closesAt &&
        b.closesAt > now,
    )
    .map((b) => ({
      position: b.position,
      prompt: state.items[b.position]?.prompt ?? '',
      answer: state.items[b.position] ? describeKey(state.items[b.position]!) : '',
      submission: b.submission,
      closesAt: iso(b.closesAt),
      vote: marking.myVotes.find((v) => v.position === b.position)?.accept ?? null,
    }))
}

function joker(state: PlayState) {
  const { marking, entrant, game } = state
  if (!marking?.jokersEnabled || !entrant || game.status !== 'playing') return null
  const reserved = marking.jokers.find((j) => j.teamId === entrant.teamId)?.reserved ?? null
  const at = progress(game)
  return {
    reserved,
    applied: jokerRound(reserved, at),
    options: game.counts
      .map((_, round) => ({ round, category: state.categories[round] ?? '' }))
      .filter(({ round }) => canReserve(round, at)),
  }
}

const showsScores = (game: Game) => game.stage === 'results' || game.status === 'finished'

function ownScore(state: PlayState) {
  const { marking, entrant, game } = state
  if (!marking || !entrant || !showsScores(game)) return null
  const mine = marking.scores.find((s) => s.teamId === entrant.teamId)
  if (!mine) return null
  return { round: mine.rounds.find((r) => r.round === game.round) ?? null, total: mine.total }
}

function review(state: PlayState) {
  const { marking, game, now } = state
  if (!marking) return null
  const item = (position: number) => state.items[position]
  return {
    groups: marking.outcome.reviews
      .filter((r) => r.position < game.revealed)
      .map((r) => ({
        position: r.position,
        prompt: item(r.position)?.prompt ?? '',
        answer: item(r.position) ? describeKey(item(r.position)!) : '',
        submission: r.submission,
        group: r.group,
        count: r.count,
      })),
    ballots: marking.outcome.ballots
      .filter((b) => b.position < game.revealed)
      .map((b) => ({
        position: b.position,
        voted: b.yes + b.no,
        eligible: b.eligible,
        closesAt: iso(b.closesAt),
        open: b.outcome === 'pending' && !!b.closesAt && b.closesAt > now,
        extendable:
          b.outcome === 'pending' &&
          !!b.closesAt &&
          b.closesAt > now &&
          b.extensions < maxExtensions,
      })),
    pending: marking.outcome.pending,
    voided: marking.outcome.voided,
  }
}

// Public standings for the shared display, following the leaderboard setting. Equal totals share
// a rank. During a round only completed rounds count, so joker use stays secret until results.
export function standings(state: PlayState) {
  const { marking, game, leaderboard } = state
  if (!marking) return null
  const done = game.stage === 'results' || game.status === 'finished'
  const shown =
    leaderboard === 'always' ||
    (leaderboard === 'round' && done) ||
    (leaderboard === 'final' && game.status === 'finished')
  if (!shown) return null
  // After an early finish the last counted round may precede the current one.
  const latest = game.status === 'finished' ? game.scoredLast : done ? game.round : game.round - 1
  const rows = [...marking.scores].sort((a, b) => b.total - a.total)
  return rows.map((s) => {
    const round = s.rounds.find((r) => r.round === latest)
    return {
      teamId: s.teamId,
      rank: 1 + rows.filter((other) => other.total > s.total).length,
      total: s.total,
      roundPoints: round?.total ?? null,
      joker: round?.joker ?? false,
    }
  })
}

// Guesses stay hidden until a tie-break is resolved; places are revealed from last to first and
// the winners only once the top place is shown.
function finale(state: PlayState) {
  const f = state.finale
  if (!f || !state.marking) return null
  const places = f.places ?? finalPlaces(state.marking.scores, f.winners ?? [])
  // One step per place below the winners, then every winner together (Q98).
  const below = places.filter((p) => p.rank > 1).length
  const steps = places.length ? below + 1 : 0
  const step = Math.min(f.step, steps)
  const top = places.length > 0 && step > below
  const revealed = f.stage === 'tiebreak' ? [] : top ? places : places.slice(places.length - step)
  const teamId = state.entrant?.teamId
  const open = f.tiebreak && !f.tiebreak.resolved ? f.tiebreak : null
  const question = open?.question.type === 'numerical' ? open.question : null
  return {
    stage: f.stage,
    shared: f.shared,
    total: places.length,
    remaining: f.stage === 'tiebreak' ? steps : steps - step,
    joint: places.filter((p) => p.rank === 1).length > 1,
    revealed,
    winners: top ? f.winners : null,
    podium: f.stage === 'done' ? places.filter((p) => p.rank <= 3) : null,
    tiebreak:
      open && question
        ? {
            number: open.number,
            prompt: question.prompt,
            unit: question.unit,
            contenders: open.contenders,
            closesAt: iso(open.closesAt),
            answered: Object.keys(open.guesses).length,
            canGuess:
              !!teamId && open.contenders.includes(teamId) && open.guesses[teamId] === undefined,
            guess: teamId ? (open.guesses[teamId] ?? null) : null,
          }
        : null,
    last: f.last
      ? {
          ...f.last,
          guesses: f.last.guesses.map((g) => ({
            ...g,
            distance: Math.abs(g.value - f.last!.answer),
          })),
        }
      : null,
  }
}

// What the shared screen follows: the host's latest released question, then each reveal.
function display(state: PlayState) {
  const { game } = state
  const open =
    game.status === 'playing' && (game.stage === 'answering' || game.stage === 'finalising')
  const latest = game.visible - 1
  const item = state.items[latest]
  return {
    current: open && item ? publicItem(item, latest) : null,
    // Every revealed answer this round, latest last, so "reveal all" shows them all.
    reveals: game.stage === 'locked' ? reveals(state) : [],
    // When an open ballot closes (time only), so the screen refreshes provisional figures.
    nextChange:
      (game.stage === 'locked' ? (state.marking?.outcome.ballots ?? []) : [])
        .filter((b) => b.outcome === 'pending' && b.closesAt && b.closesAt > state.now)
        .map((b) => b.closesAt!.toISOString())
        .sort()[0] ?? null,
    standings: standings(state),
  }
}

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
          review: review(state),
          // Who has decided, never which round they chose.
          jokers: (state.marking?.jokersEnabled ? state.marking.jokers : []).map((j) => ({
            teamId: j.teamId,
            decided: j.reserved !== null || jokerRound(j.reserved, progress(game)) !== null,
          })),
          scores: state.marking && showsScores(game) ? state.marking.scores : null,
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
    // Host commands send this back; a command against an older state is refused (M11).
    version: game.version,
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
    revealed: game.revealed,
    lastRound: game.scoredLast,
    reveals: reveals(state),
    ballots: ballots(state),
    joker: joker(state),
    score: ownScore(state),
    questions,
    ...(entrant && !finished
      ? { sheet: { answers: state.answers, finished: entrant.finishedRound === game.round } }
      : {}),
    ...(host ? { host } : {}),
    ...(role === 'display' ? { display: display(state) } : {}),
    // Same standings on every screen, following the leaderboard setting.
    // Hidden during tie-breaks and the countdown, so no screen learns the order early.
    standings: (() => {
      if (state.finale && state.finale.stage !== 'done') return null
      const rows = standings(state)
      return rows ? withMovement(rows) : null
    })(),
    finale: finale(state),
  }
}
export type GameView = ReturnType<typeof projectGame>
