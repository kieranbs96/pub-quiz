import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('setup does not leak the bank when opened without host access', async ({ page }) => {
  await page.goto('/setup')
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Unlock hosting')
  await expect(page.getByRole('button', { name: 'Quick Start' })).toHaveCount(0)
})

test('development rehearsal, shortage, server projections and exposure guard', async ({
  page,
  context,
}) => {
  test.skip(process.env.TEST_DEVELOPMENT_ACCESS !== '1', 'Requires the isolated development branch')
  const secret = process.env.HOST_PASSCODE
  if (!secret) throw new Error('Missing temporary test passcode')
  const origin = 'http://127.0.0.1:3179'
  const send = (data: object) => context.request.post('/api/setup', { headers: { origin }, data })
  await page.goto('/')
  await page.getByRole('button', { name: 'Host a Quiz' }).click()
  await page.getByLabel('Host passcode').fill(secret)
  await page.getByRole('button', { name: 'Unlock hosting' }).click()
  await page.getByRole('link', { name: 'Set up a quiz' }).click()
  await expect(page.getByRole('heading', { name: 'Quiz setup' })).toBeVisible()
  await page.getByRole('button', { name: 'Quick Start' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('verified')
  await page.getByRole('button', { name: 'Rehearse with drafts' }).click()
  await expect(page.getByLabel('Number of rounds')).toHaveValue('2')
  await page.getByRole('button', { name: 'Prepare rehearsal' }).click()
  await expect(page.getByRole('heading', { name: 'Round review' })).toBeVisible()
  const response = await send({ action: 'inventory' })
  expect(response.status()).toBe(200)
  expect(await response.text()).not.toMatch(/"prompt"|"answer"|"source"|"exposed"/)
  expect((await send({ action: 'replace', round: 0, item: 0 })).status()).toBe(422)
  await page.reload()
  await page.getByRole('button', { name: 'Edit settings' }).click()
  await page.getByText('Rules', { exact: true }).click()
  await page.getByLabel('Host mode').selectOption('quizmaster')
  await page.getByRole('button', { name: 'Prepare rehearsal' }).click()
  await expect(page.getByText('Show questions and answers').first()).toBeVisible()
  await page.getByText('Show questions and answers').first().click()
  await expect(page.getByRole('button', { name: 'Replace question 1', exact: true })).toBeVisible()
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(scan.violations.map((v) => v.id)).toEqual([])
  await page.getByRole('button', { name: 'Edit settings' }).click()
  await page.getByText('Rules', { exact: true }).click()
  await page.getByLabel('Host mode').selectOption('playing')
  await page.getByRole('button', { name: 'Prepare rehearsal' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Previously previewed')
  expect(
    (
      await context.request.post('/api/access', { headers: { origin }, data: { action: 'forget' } })
    ).status(),
  ).toBe(200)
  expect((await send({ action: 'inventory' })).status()).toBe(403)
})
