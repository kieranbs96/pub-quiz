import { expect, test } from 'vitest'
import { readAppearance, defaults } from '../../src/appearance'

test.each([null, '{', 'null', '{"light":"false"}', '{"large":true}'])(
  'invalid settings %s use dark defaults',
  (raw) => {
    expect(readAppearance(raw)).toEqual(defaults)
  },
)

test('restores only recognised boolean preferences', () => {
  const settings = { ...defaults, light: true, large: true }
  expect(readAppearance(JSON.stringify({ ...settings, room: 'private' }))).toEqual(settings)
  expect(defaults.light).toBe(false)
})
