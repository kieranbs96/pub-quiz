import { expect, test } from 'vitest'
import { assertDevelopment } from '../../src/access/development'

const env = {
  NODE_ENV: 'test',
  NEON_BRANCH: 'development',
  NEON_BRANCH_ID: 'br-frosty-mud-bj8wwb2x',
  DATABASE_URL: 'postgresql://ep-green-cake-bjuinlth-pooler.c-3.eu-west-2.aws.neon.tech/db',
  DATABASE_URL_UNPOOLED: 'postgresql://ep-green-cake-bjuinlth.c-3.eu-west-2.aws.neon.tech/db',
} as const

test('permits only development, with distinct pooled and migration endpoints', () => {
  expect(assertDevelopment(env)).toBe(env.DATABASE_URL)
  expect(assertDevelopment(env, true)).toBe(env.DATABASE_URL_UNPOOLED)
  for (const override of [
    { NEON_BRANCH: 'production' },
    { NEON_BRANCH_ID: 'other' },
    { DATABASE_URL: '' },
    { DATABASE_URL: 'postgresql://other.invalid/db' },
  ]) {
    expect(() => assertDevelopment({ ...env, ...override })).toThrow()
  }
  expect(() =>
    assertDevelopment({ ...env, DATABASE_URL_UNPOOLED: env.DATABASE_URL }, true),
  ).toThrow()
})
