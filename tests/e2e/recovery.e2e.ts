import { expect, test, type Page } from '@playwright/test'

const origin = 'http://127.0.0.1:3179'
const post = (page: Page, data: object) =>
  page.request.post('/api/rooms', { headers: { origin }, data })
const view = async (page: Page) => (await (await post(page, { action: 'view' })).json()).view

test('development: offline drafts, realtime outage, host reload and duplicate commands recover', async ({
  browser,
}) => {
  test.skip(process.env.TEST_DEVELOPMENT_ACCESS !== '1', 'Requires the isolated development branch')
  test.setTimeout(150_000)
  const secret = process.env.HOST_PASSCODE
  if (!secret) throw new Error('Missing temporary test passcode')
  const hostContext = await browser.newContext({ baseURL: origin })
  const teamContext = await browser.newContext({ baseURL: origin })
  const host = await hostContext.newPage()
  await host.goto('/')
  await host.getByRole('button', { name: 'Host a Quiz' }).click()
  await host.getByLabel('Host passcode').fill(secret)
  await host.getByRole('button', { name: 'Unlock hosting' }).click()
  await host.getByRole('link', { name: 'Set up a quiz' }).click()
  await host.getByRole('button', { name: 'Rehearse with drafts' }).click()
  await host.getByRole('button', { name: 'Prepare rehearsal' }).click()
  await host.getByRole('button', { name: 'Open lobby' }).click()
  await expect(host).toHaveURL('/room')
  const { code } = await view(host)
  const team = await teamContext.newPage()
  await team.goto('/')
  await team.getByLabel('Room code').fill(code)
  await team.getByRole('button', { name: 'Join a Quiz' }).click()
  await team.getByLabel('Team name').fill('Flaky Wi-Fi')
  await team.getByRole('button', { name: 'Join as team' }).click()
  await expect(team.getByText('Live', { exact: true })).toBeVisible({ timeout: 15_000 })

  await host.getByRole('button', { name: 'Start quiz' }).click()
  await expect(host.getByRole('button', { name: 'Release first question' })).toBeVisible()
  // Duplicate delivery of a host command made against the same view: applied once.
  const revision = (await view(host)).game.version as number
  const [a, b] = await Promise.all([
    post(host, { action: 'play', command: 'present', expect: revision }),
    post(host, { action: 'play', command: 'present', expect: revision }),
  ])
  expect([a.status(), b.status()].sort()).toEqual([200, 409])
  expect((await view(host)).game.visible).toBe(1)
  await expect(team.locator('article')).toHaveCount(1, { timeout: 10_000 })

  // Offline while answering: the draft is kept and saved once the connection returns.
  const card = team.locator('article').first()
  await teamContext.setOffline(true)
  if (await card.getByRole('textbox').count()) await card.getByRole('textbox').fill('42')
  else await card.getByRole('radio').first().check()
  await expect(card.getByText('Offline. Will retry.')).toBeVisible({ timeout: 10_000 })
  await teamContext.setOffline(false)
  await expect(card.getByText('Saved', { exact: true })).toBeVisible({ timeout: 20_000 })
  // Live updates come back, so the phone stops polling.
  await expect(team.getByText('Live', { exact: true })).toBeVisible({ timeout: 45_000 })

  // The host reloads mid-round and carries on with the same controls and state.
  await host.reload()
  await expect(host.getByRole('button', { name: 'Release question 2' })).toBeVisible({
    timeout: 10_000,
  })
  await host.getByRole('button', { name: 'Release question 2' }).click()
  await expect(team.locator('article')).toHaveCount(2, { timeout: 10_000 })
  await team.reload()
  await expect(team.locator('article').first().getByText('Saved', { exact: true })).toBeVisible()

  await post(host, { action: 'close' })
  for (const context of [hostContext, teamContext]) {
    await context.request.post('/api/access', { headers: { origin }, data: { action: 'forget' } })
    await context.close()
  }
})
