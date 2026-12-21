import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const origin = 'http://127.0.0.1:3179'
const tags = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']
const axe = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(tags).analyze()).violations.map((v) => v.id)

test('without a room, pages explain what to do and the API refuses foreign origins', async ({
  page,
}) => {
  await page.goto('/room')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('not in a room')
  await page.goto('/join')
  await expect(page.getByRole('link', { name: 'homepage' })).toBeVisible()
  const foreign = await page.request.post('/api/rooms', {
    headers: { origin: 'https://evil.invalid' },
    data: { action: 'view' },
  })
  expect(foreign.status()).toBe(403)
  const token = await page.request.post('/api/rooms/token', { headers: { origin }, data: {} })
  expect(token.status()).toBe(403)
})

async function openLobby(page: Page, secret: string) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Host a Quiz' }).click()
  await page.getByLabel('Host passcode').fill(secret)
  await page.getByRole('button', { name: 'Unlock hosting' }).click()
  await page.getByRole('link', { name: 'Set up a quiz' }).click()
  await page.getByRole('button', { name: 'Rehearse with drafts' }).click()
  await page.getByRole('button', { name: 'Prepare rehearsal' }).click()
  await page.getByRole('button', { name: 'Open lobby' }).click()
  await expect(page).toHaveURL('/room')
  await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible()
  const view = await (
    await page.request.post('/api/rooms', { headers: { origin }, data: { action: 'view' } })
  ).json()
  return { code: view.view.code as string, invite: view.view.invite as string }
}

async function joinByCode(context: BrowserContext, code: string, name: string) {
  const page = await context.newPage()
  await page.goto('/')
  await page.getByLabel('Room code').fill(`${code.slice(0, 3)} ${code.slice(3)}`)
  await page.getByRole('button', { name: 'Join a Quiz' }).click()
  await expect(page).toHaveURL('/join')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: 'Join as team' }).click()
  await expect(page).toHaveURL('/room')
  return page
}

test('development: two phones, a TV and polling see the same lobby; host controls are enforced', async ({
  browser,
}) => {
  test.skip(process.env.TEST_DEVELOPMENT_ACCESS !== '1', 'Requires the isolated development branch')
  test.setTimeout(120_000)
  const secret = process.env.HOST_PASSCODE
  if (!secret) throw new Error('Missing temporary test passcode')
  const fresh = () => browser.newContext({ baseURL: origin })
  const hostContext = await fresh()
  const playerContext = await fresh()
  const tvContext = await fresh()
  const slowContext = await fresh()
  // Realtime blocked: this phone must keep up through polling alone.
  await slowContext.route(/ably/, (route) => route.abort())
  const host = await hostContext.newPage()
  const { code, invite } = await openLobby(host, secret)
  expect(code).toMatch(/^\d{6}$/)
  await expect(host.getByText('Live', { exact: true })).toBeVisible({ timeout: 15_000 })
  expect(await axe(host)).toEqual([])

  const player = await joinByCode(playerContext, code, 'Quiz Owls')
  await expect(host.getByText('Quiz Owls', { exact: true })).toBeVisible({ timeout: 10_000 })
  const playerView = await (
    await player.request.post('/api/rooms', { headers: { origin }, data: { action: 'view' } })
  ).text()
  expect(playerView).not.toMatch(/"invite"|"plan"|"prompt"|"answer"/)
  expect(await axe(player)).toEqual([])

  const slow = await joinByCode(slowContext, code, 'Slow Badgers')
  await expect(slow.getByText('Checking for updates every few seconds')).toBeVisible({
    timeout: 15_000,
  })
  await expect(slow.getByText('Quiz Owls', { exact: true })).toBeVisible()
  await expect(host.getByText('Slow Badgers', { exact: true })).toBeVisible({ timeout: 10_000 })

  const tv = await tvContext.newPage()
  await tv.goto(`/join#${invite}`)
  await expect(tv).toHaveURL(`${origin}/join`)
  await tv.getByRole('button', { name: 'Join as display' }).click()
  await expect(tv.getByRole('img', { name: 'QR code to join this room' })).toBeVisible()
  await expect(tv.getByText('Slow Badgers', { exact: true })).toBeVisible()
  await expect(tv.getByRole('button')).toHaveCount(0)
  expect(await axe(tv)).toEqual([])

  await player.getByRole('button', { name: 'Ready', exact: true }).click()
  await expect(player.getByRole('button', { name: 'Ready', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(tv.getByText(/1 ready/)).toBeVisible({ timeout: 10_000 })
  await expect(slow.getByText(/1 ready/)).toBeVisible({ timeout: 10_000 })
  await player.getByRole('button', { name: 'Send 🔥' }).click()
  await expect(host.getByText('🔥 Quiz Owls')).toBeVisible({ timeout: 10_000 })

  // Players cannot use host controls, even directly.
  const forged = await player.request.post('/api/rooms', {
    headers: { origin },
    data: { action: 'entry', locked: true },
  })
  expect(forged.status()).toBe(403)
  await host.getByRole('button', { name: 'Lock entry' }).click()
  await expect(tv.getByText('Entry is locked.')).toBeVisible({ timeout: 10_000 })
  const late = await fresh()
  const latePage = await late.newPage()
  await latePage.goto('/')
  await latePage.getByLabel('Room code').fill(code)
  await latePage.getByRole('button', { name: 'Join a Quiz' }).click()
  await expect(latePage.getByRole('main').getByRole('alert').first()).toContainText('locked')

  await host.getByRole('button', { name: 'Remove Slow Badgers' }).click()
  // The confirmation takes keyboard focus; Keep returns it to the trigger.
  await expect(host.getByRole('button', { name: 'Remove Slow Badgers' })).toBeFocused()
  await host.keyboard.press('Tab')
  await host.keyboard.press('Enter')
  await expect(host.getByRole('button', { name: 'Remove Slow Badgers' })).toBeFocused()
  await host.keyboard.press('Enter')
  await host.getByRole('button', { name: 'Remove Slow Badgers' }).press('Enter')
  await expect(host.locator('#teams-heading')).toBeFocused()
  await expect(slow.getByRole('heading', { level: 1 })).toContainText('removed', {
    timeout: 10_000,
  })
  const revoked = await slow.request.post('/api/rooms/token', { headers: { origin }, data: {} })
  expect(revoked.status()).toBe(403)

  await host.getByRole('button', { name: 'Close room' }).click()
  await host.getByRole('button', { name: 'Close room for everyone' }).click()
  await expect(host).toHaveURL('/setup')
  await expect(player.getByRole('heading', { level: 1 })).toContainText('closed', {
    timeout: 10_000,
  })
  for (const context of [hostContext, playerContext, tvContext, slowContext, late]) {
    await context.request.post('/api/access', { headers: { origin }, data: { action: 'forget' } })
    await context.close()
  }
})
