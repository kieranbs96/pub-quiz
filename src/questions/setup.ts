import { z } from 'zod'
import { categories } from './editorial'

export const topics = [...categories, 'Pot Luck'] as const
export const difficulties = ['mixed', 'easy', 'medium', 'hard'] as const
const roundSchema = z.strictObject({
  category: z.enum(topics),
  count: z.int().min(5).max(15),
  difficulty: z.enum(difficulties),
  locked: z.boolean(),
})
export const setupSchema = z.strictObject({
  rounds: z.array(roundSchema).min(1).max(10),
  role: z.enum(['playing', 'quizmaster']),
  pool: z.enum(['draft', 'verified']),
  mix: z.enum(['classic', 'casual', 'traditional']),
  joker: z.boolean(),
  leaderboard: z.enum(['round', 'final', 'always']),
})
export type Setup = z.infer<typeof setupSchema>
export type Round = Setup['rounds'][number]
export type Preset = 'classic' | 'short' | 'full' | 'rehearsal'

export function preset(name: Preset): Setup {
  const length = { classic: 5, short: 3, full: 8, rehearsal: 2 }[name]
  return {
    pool: name === 'rehearsal' ? 'draft' : 'verified',
    role: 'playing',
    joker: true,
    leaderboard: 'round',
    mix: 'classic',
    rounds: categories.slice(0, length).map((category) => ({
      category,
      count: name === 'short' ? 5 : 10,
      difficulty: 'mixed',
      locked: false,
    })),
  }
}

export function shuffleCategories(rounds: Round[]): Round[] {
  const locked = rounds.filter((r) => r.locked).map((r) => r.category)
  const available = categories.filter((category) => !locked.includes(category))
  return rounds.map((round) => {
    if (round.locked) return round
    const index = Math.floor(Math.random() * available.length)
    const [category] = available.splice(index, 1)
    return { ...round, category: category ?? round.category }
  })
}
