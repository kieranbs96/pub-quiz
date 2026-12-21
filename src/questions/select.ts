import type { Question } from './editorial'
import type { Setup } from './setup'

type Round = Setup['rounds'][number]
type Selection = { rounds: Question[][]; reused: number } | { error: string }

const minimumRoundSize = 5
const mixed = { easy: 3, medium: 5, hard: 2 }
const classic = { free_text: 5, multiple_choice: 3, true_false: 1, numerical: 1 }

function eligible(q: Question, round: Round) {
  return (
    (round.category === 'Pot Luck' || q.category === round.category) &&
    (round.difficulty === 'mixed' || q.difficulty === round.difficulty)
  )
}

function shuffled(rows: Question[]) {
  const copy = [...rows]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy
}

// An extra slot can increase one difficulty and one format. Follow alternating
// swaps to find compatible pairs even when the direct combination is absent.
function* additions(pool: Question[], chosen: Question[], difficulty: Question['difficulty']) {
  const paths = new Map<Question['difficulty'], Question[]>([[difficulty, chosen]])
  for (const [needed, path] of paths) {
    for (const q of pool) {
      if (q.difficulty !== needed) continue
      const candidate = [...path, q]
      yield { candidate, type: q.type }
      for (const other of chosen) {
        if (other.type === q.type && !paths.has(other.difficulty)) {
          paths.set(
            other.difficulty,
            candidate.filter((item) => item !== other),
          )
        }
      }
    }
  }
}

function nextChoice(pool: Question[], chosen: Question[], round: Round, mix: Setup['mix']) {
  // Equal combinations are interchangeable here; the pool is already shuffled.
  const options = new Map<string, Question>()
  for (const q of pool) {
    if (!chosen.includes(q)) options.set(`${q.category}:${q.type}:${q.difficulty}`, q)
  }
  const candidates = [...options.values()]
  const deficit = (target: number, actual: number) =>
    Math.min(1, Math.max(0, (target * round.count) / 10 - actual))
  const formatScore = (type: Question['type']) => {
    if (mix === 'casual') return Number(type === 'multiple_choice' || type === 'true_false')
    if (mix === 'traditional') return 0
    return deficit(classic[type], chosen.filter((q) => q.type === type).length)
  }
  let best = chosen
  let score = -1
  let variety = 0
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    const difficultyScore =
      round.difficulty === 'mixed'
        ? deficit(mixed[difficulty], chosen.filter((q) => q.difficulty === difficulty).length)
        : 0
    for (const { candidate, type } of additions(candidates, chosen, difficulty)) {
      const value = difficultyScore + formatScore(type)
      const topics =
        round.category === 'Pot Luck' ? new Set(candidate.map((q) => q.category)).size : 1
      if (value > score || (value === score && topics > variety)) {
        best = candidate
        score = value
        variety = topics
      }
    }
  }
  return best
}

// Follow a vacancy through previously filled rounds. The first spare question
// reachable in inventory order adds the least history cost to the whole quiz.
function augment(rounds: Question[][], requests: Round[], spare: Question[]) {
  const start = rounds.length - 1
  const paths = new Map<number, Question[][]>([[start, rounds]])
  for (const [vacancy, path] of paths) {
    rounds.forEach((items, owner) => {
      if (paths.has(owner)) return
      const movable = items.find((q) => eligible(q, requests[vacancy]!))
      if (!movable) return
      paths.set(
        owner,
        path.map((row, index) => {
          if (index === owner) return row.filter((q) => q !== movable)
          if (index === vacancy) return [...row, movable]
          return row
        }),
      )
    })
  }
  for (const q of spare) {
    for (const [vacancy, path] of paths) {
      if (eligible(q, requests[vacancy]!)) {
        return path.map((row, index) => (index === vacancy ? [...row, q] : row))
      }
    }
  }
  return null
}

function match(
  bank: Question[],
  setup: Setup,
  seen?: Map<string, number>,
): { rounds: Question[][] } | { short: number; available: number } {
  let rounds: Question[][] = []
  let spare = bank.filter(
    (q) => setup.mix !== 'traditional' || q.type === 'free_text' || q.type === 'numerical',
  )
  for (const request of setup.rounds) {
    const fresh = spare.filter((q) => !seen?.has(q.id) && eligible(q, request))
    // Availability checks need only a feasible assignment, not a balanced one.
    let chosen = seen && fresh.length > request.count ? [] : fresh.slice(0, request.count)
    while (chosen.length < Math.min(fresh.length, request.count)) {
      chosen = nextChoice(fresh, chosen, request, setup.mix)
    }
    rounds = [...rounds, chosen]
    spare = spare.filter((q) => !chosen.includes(q))
    while (rounds.at(-1)!.length < request.count) {
      const extended = augment(rounds, setup.rounds, spare)
      if (!extended) return { short: rounds.length - 1, available: rounds.at(-1)!.length }
      rounds = extended
      const used = new Set(rounds.flat())
      spare = spare.filter((q) => !used.has(q))
    }
  }
  return { rounds }
}

function shortage(bank: Question[], setup: Setup, index: number, available: number) {
  const round = setup.rounds[index]!
  const others = setup.rounds.filter((_, i) => i !== index)
  // Reserve the rest of the quiz before recommending a shorter round.
  const check = match(bank, { ...setup, rounds: [...others, round] })
  const othersFit = 'short' in check && check.short === others.length
  const count = othersFit ? check.available : available
  const message = `Round ${index + 1} (${round.category}, ${round.difficulty}): only ${count} of ${round.count} distinct ${setup.pool} questions fit this setup.`
  const works = (change: Partial<Round>) =>
    'rounds' in match(bank, { ...setup, rounds: [...others, { ...round, ...change }] })
  const options = [
    othersFit && count >= minimumRoundSize && `shorten this round to ${count}`,
    round.difficulty !== 'mixed' && works({ difficulty: 'mixed' }) && 'switch to Mixed difficulty',
    round.category !== 'Pot Luck' && works({ category: 'Pot Luck' }) && 'choose Pot Luck',
    setup.mix === 'traditional' &&
      'rounds' in match(bank, { ...setup, mix: 'classic' }) &&
      'choose Classic instead of Traditional',
  ].filter(Boolean)
  if (options.length) return `${message} Try to ${options.join(' or ')}.`
  if (othersFit && others.length) return `${message} Try removing this round.`
  return `${message} Add more eligible questions or change the quiz settings.`
}

export function selectRounds(bank: Question[], setup: Setup, history: string[] = []): Selection {
  const seen = new Map(history.map((id, index) => [id, index]))
  const unique = new Map(bank.filter((q) => q.status === setup.pool).map((q) => [q.id, q]))
  const inventory = shuffled([...unique.values()]).sort(
    (a, b) => (seen.get(a.id) ?? -1) - (seen.get(b.id) ?? -1),
  )
  const result = match(inventory, setup, seen)
  if ('short' in result)
    return { error: shortage(inventory, setup, result.short, result.available) }
  const reused = result.rounds.flat().filter((q) => seen.has(q.id)).length
  return { rounds: result.rounds.map(shuffled), reused }
}
