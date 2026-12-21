import { expect, test } from '@playwright/test'

test('homepage identifies the project and never exposes a database credential', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Pub Quiz' })).toBeVisible()
  expect(await page.content()).not.toContain('postgresql://')
})

test('anonymous users cannot trigger database checks', async ({ request }) => {
  const response = await request.post('/api/health/postgres')
  expect(response.status()).toBe(404)
})

test('production server queries Neon Postgres through Drizzle', async ({ request }) => {
  const token = process.env.DATABASE_PROBE_TOKEN
  test.skip(!token, 'Opt in by setting DATABASE_PROBE_TOKEN for both server and test process')
  const response = await request.post('/api/health/postgres', {
    headers: { authorization: `Bearer ${token}` },
  })
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ postgres: 'ok' })
})
