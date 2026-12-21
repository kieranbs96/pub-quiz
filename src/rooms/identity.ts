import { z } from 'zod'

// Fixed choices: no uploads, no arbitrary markup, and the name always carries identity.
export const emojis = [
  '🦉', '🐙', '🦊', '🐝', '🦄', '🐢', '🦖', '🐧', '🦁', '🐸', '🦀', '🐳',
  '🍕', '🌮', '🍩', '🍺', '🎸', '🚀', '🎩', '🧠', '⚡', '🌈', '🍀', '🔥',
] as const // prettier-ignore
export const colours = [
  'coral',
  'mint',
  'yellow',
  'lavender',
  'sky',
  'orange',
  'pink',
  'lime',
] as const
export const nameLength = 24

const adjectives = ['Quizzical', 'Mighty', 'Clever', 'Dashing', 'Lucky', 'Cosmic', 'Jolly', 'Brainy',
  'Sneaky', 'Fearless', 'Curious', 'Electric', 'Golden', 'Midnight', 'Thunder', 'Velvet'] // prettier-ignore
const nouns = ['Owls', 'Otters', 'Badgers', 'Pints', 'Penguins', 'Foxes', 'Llamas', 'Wizards',
  'Pirates', 'Robins', 'Hedgehogs', 'Ravens', 'Squirrels', 'Pandas', 'Geese', 'Bees'] // prettier-ignore

export function cleanName(value: string) {
  return value.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

export function nameKey(value: string) {
  return cleanName(value).normalize('NFKC').toLowerCase()
}

const name = z
  .string()
  .max(nameLength * 4)
  // Reject control and invisible formatting characters before whitespace is collapsed.
  .refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value.replace(/[\t ]/g, '')), 'Use visible characters')
  .transform(cleanName)
  .refine((value) => [...value].length <= nameLength, `Use up to ${nameLength} characters`)
  .refine((value) => /[\p{L}\p{N}]/u.test(value), 'Include at least one letter or number')

export const teamSchema = z.strictObject({
  name,
  emoji: z.enum(emojis),
  colour: z.enum(colours),
})
export type TeamIdentity = z.infer<typeof teamSchema>

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!
}

export function randomIdentity(taken: ReadonlySet<string> = new Set()): TeamIdentity {
  const free = adjectives
    .flatMap((adjective) => nouns.map((noun) => `${adjective} ${noun}`))
    .filter((candidate) => !taken.has(nameKey(candidate)))
  const fallback = `Team ${Math.floor(1000 + Math.random() * 9000)}`
  return { name: free.length ? pick(free) : fallback, emoji: pick(emojis), colour: pick(colours) }
}
