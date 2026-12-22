import type { Question } from '../questions/editorial'
import type { AnswerValue } from './view'

export type AutoMark = 'correct' | 'incorrect' | 'review' | 'blank'

// Q93: conservative tolerance. Thresholds are deliberately small and named.
const typoLength = 5
const singleTypo = 1
const reviewTypos = 2
const partialLength = 4

export function normaliseText(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(the|a|an) /, '')
}

// Optimal string alignment distance: a swap of adjacent letters counts as one typo.
export function typoDistance(a: string, b: string) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        best = Math.min(best, rows[i - 2]![j - 2]! + 1)
      rows[i]![j] = best
    }
  return rows[a.length]![b.length]!
}

// Digits, or a valid Roman numeral such as "ii" or "xiv", make a word a number.
const roman = /^(?=[mdclxvi])m{0,4}(c[md]|d?c{0,3})(x[cl]|l?x{0,3})(i[xv]|v?i{0,3})$/
const isNumber = (word: string) => /\d/.test(word) || roman.test(word)
const numbersIn = (words: string[]) => words.filter(isNumber).join(' ')

// Total typos between two answers word by word, or Infinity if any word must match exactly.
function typos(given: string[], key: string[]) {
  if (given.length !== key.length) return Number.POSITIVE_INFINITY
  let total = 0
  for (const [i, word] of given.entries()) {
    const target = key[i]!
    if (word === target) continue
    if (isNumber(word) || isNumber(target) || target.length < typoLength)
      return Number.POSITIVE_INFINITY
    total += typoDistance(word, target)
  }
  return total
}

// A partial match, such as a surname alone or a misspelt word of the key, needs a human.
function partial(given: string[], key: string[]) {
  return key.some(
    (part) =>
      !isNumber(part) &&
      given.some(
        (word) =>
          (part.length >= partialLength && word === part) ||
          (part.length >= typoLength && typoDistance(word, part) <= reviewTypos),
      ),
  )
}

function markText(submission: string, candidates: string[]): AutoMark {
  const given = normaliseText(submission)
  if (!given) return 'blank'
  const keys = candidates.map(normaliseText).filter(Boolean)
  if (keys.includes(given)) return 'correct'
  const words = given.split(' ')
  // Numbers (years, sequels, monarchs, missions) never get spelling tolerance.
  const usable = keys
    .map((key) => key.split(' '))
    .filter((key) => numbersIn(key) === numbersIn(words))
  const best = Math.min(...usable.map((key) => typos(words, key)))
  if (best <= singleTypo) return 'correct'
  if (best <= reviewTypos) return 'review'
  if (usable.some((key) => partial(words, key))) return 'review'
  // An answer with no numbers that only dropped a numeral word (such as "Robot" for "I, Robot")
  // is a partial match for a human, not a wrong number.
  const dropped = !numbersIn(words) && keys.some((key) => partial(words, key.split(' ')))
  return dropped ? 'review' : 'incorrect'
}

export function markAnswer(question: Question, value: AnswerValue, extras: string[]): AutoMark {
  if (value === null || (typeof value === 'string' && !value.trim())) return 'blank'
  switch (question.type) {
    case 'free_text':
      return typeof value === 'string'
        ? markText(value, [question.answer, ...question.acceptedAnswers, ...extras])
        : 'incorrect'
    case 'multiple_choice':
      return value === question.answer ? 'correct' : 'incorrect'
    case 'true_false':
      return value === question.answer ? 'correct' : 'incorrect'
    case 'numerical':
      return typeof value === 'number' && Math.abs(value - question.answer) <= question.tolerance
        ? 'correct'
        : 'incorrect'
  }
}
