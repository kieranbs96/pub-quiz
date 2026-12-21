import { z } from 'zod'
import { question, summarise, type Question } from './editorial'
import { selectRounds } from './select'
import { setupSchema } from './setup'

const historySchema = z.array(z.string().max(120)).max(2500)
const round = z.int().min(0).max(9)
export const planCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('inventory') }),
  z.strictObject({ action: z.literal('prepare'), setup: setupSchema, history: historySchema }),
  z.strictObject({ action: z.literal('regenerate'), round }),
  z.strictObject({ action: z.literal('replace'), round, item: z.int().min(0).max(14) }),
])
export const planSchema = z.strictObject({
  setup: setupSchema,
  rows: z.array(z.array(question)),
  exposed: z.array(z.string()),
  history: historySchema,
})
export type Plan = z.infer<typeof planSchema>
export type Command = z.infer<typeof planCommand>
type Change = Exclude<Command, { action: 'inventory' }>

function freeze(
  setup: Plan['setup'],
  rows: Question[][],
  exposed: string[],
  history: string[],
): Plan {
  const visible = setup.role === 'quizmaster' ? rows.flat().map((q) => q.id) : []
  return { setup, rows, history, exposed: [...new Set([...exposed, ...visible])] }
}

function changeRound(
  command: Exclude<Change, { action: 'prepare' }>,
  bank: Question[],
  current: Plan,
) {
  const { setup, rows, exposed, history } = current
  const index = command.round
  const rule = setup.rounds[index]
  const existing = rows[index]
  if (!existing || !rule) return { error: 'Choose a round in this quiz.' }
  const replace = command.action === 'replace'
  if (replace && (setup.role !== 'quizmaster' || !existing[command.item]))
    return { error: 'Only a dedicated quizmaster may replace a question.' }
  const reserved = rows
    .filter((_, i) => replace || i !== index)
    .flat()
    .map((q) => q.id)
  const blocked = new Set([...reserved, ...exposed])
  const options = bank.filter((q) => !blocked.has(q.id))
  const target = { ...setup, rounds: [{ ...rule, count: replace ? 1 : rule.count }] }
  const picked = selectRounds(options, target, history)
  if ('error' in picked)
    return {
      error: 'No unused alternative fits this round. Try changing the category or difficulty.',
    }
  const fresh = picked.rounds[0]!
  const revised = replace ? existing.map((q, i) => (i === command.item ? fresh[0]! : q)) : fresh
  return freeze(
    setup,
    rows.map((r, i) => (i === index ? revised : r)),
    exposed,
    history,
  )
}

export function planQuiz(
  command: Change,
  bank: Question[],
  current?: Plan,
): Plan | { error: string } {
  if (command.action !== 'prepare')
    return current ? changeRound(command, bank, current) : { error: 'Prepare your quiz first.' }
  const { setup, history } = command
  const exposed = current?.exposed ?? []
  const excluded = new Set(setup.role === 'playing' ? exposed : [])
  const selected = selectRounds(
    bank.filter((q) => !excluded.has(q.id)),
    setup,
    history,
  )
  if ('error' in selected) {
    if (excluded.size)
      return {
        error: `Previously previewed questions are excluded for playing hosts. ${selected.error}`,
      }
    return selected
  }
  return freeze(setup, selected.rounds, exposed, history)
}

// A playing host must never receive a question, ID, source or answer key.
export function projectPlan(plan: Plan) {
  const seen = new Set(plan.history)
  return {
    setup: plan.setup,
    reused: plan.rows.flat().filter((q) => seen.has(q.id)).length,
    rounds: plan.rows.map((rows) => {
      const { types, difficulty } = summarise(rows)
      return {
        types,
        difficulty,
        ...(plan.setup.role === 'quizmaster'
          ? {
              questions: rows.map(({ prompt, answer }) => ({ prompt, answer })),
            }
          : {}),
      }
    }),
  }
}
export type View = ReturnType<typeof projectPlan>
