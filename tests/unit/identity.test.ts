import { expect, test } from 'vitest'
import { colours, emojis, nameKey, randomIdentity, teamSchema } from '../../src/rooms/identity'

test('team names are trimmed, collapsed and compared without case or width differences', () => {
  const team = teamSchema.parse({ name: '  The   Quizzly  Bears ', emoji: '🦉', colour: 'mint' })
  expect(team.name).toBe('The Quizzly Bears')
  expect(nameKey('THE quizzly bears')).toBe(nameKey(team.name))
  expect(nameKey('ＱＵＩＺ')).toBe(nameKey('quiz'))
})

test('rejects empty, oversized, control-character and unlisted identities', () => {
  const ok = { name: 'Owls', emoji: '🦉', colour: 'mint' }
  expect(teamSchema.safeParse(ok).success).toBe(true)
  for (const name of ['', '   ', 'x'.repeat(25), 'Bad\u0000name', 'Line\nbreak', '\u200b\u200b'])
    expect(teamSchema.safeParse({ ...ok, name }).success, JSON.stringify(name)).toBe(false)
  expect(teamSchema.safeParse({ ...ok, emoji: '<img>' }).success).toBe(false)
  expect(teamSchema.safeParse({ ...ok, colour: '#fff' }).success).toBe(false)
  expect(teamSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false)
})

test('random identities are valid and avoid names already taken', () => {
  const taken = new Set<string>()
  for (let i = 0; i < 40; i++) {
    const identity = randomIdentity(taken)
    expect(teamSchema.parse(identity)).toEqual(identity)
    expect(taken.has(nameKey(identity.name))).toBe(false)
    taken.add(nameKey(identity.name))
  }
  expect(emojis.length).toBeGreaterThanOrEqual(16)
  expect(colours.length).toBeGreaterThanOrEqual(8)
})
