import { expect, test } from '@playwright/test'

test('host access explains throttling and recovers from an unavailable server', async ({
  page,
}) => {
  await page.route('**/api/access', (route) =>
    route.fulfill({ status: 503, json: { canHost: false } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Host a Quiz' }).click()
  const panel = page.getByRole('dialog')
  await expect(panel.getByRole('alert')).toContainText('unavailable')
  await page.route('**/api/access', (route) =>
    route.fulfill({ status: 429, json: { canHost: false } }),
  )
  await panel.getByLabel('Host passcode').fill('not-a-secret')
  await panel.getByRole('button', { name: 'Unlock hosting' }).click()
  await expect(panel.getByRole('alert')).toContainText('one minute')
})

test('development only: guest, host upgrade, remembered access, revocation', async ({
  page,
  context,
}) => {
  test.skip(
    process.env.TEST_DEVELOPMENT_ACCESS !== '1',
    'Requires isolated development server with temporary credentials',
  )
  const secret = process.env.HOST_PASSCODE
  if (!secret) throw new Error('Set a temporary test passcode')
  const origin = 'http://127.0.0.1:3179'
  const cookie = async () =>
    (await context.cookies()).find((item) => item.name === '__Host-pub-quiz')
  await page.goto('/')
  await page.getByLabel('Room code').fill('012 345')
  await page.getByRole('button', { name: 'Join a Quiz' }).click()
  await expect(page.getByRole('status')).toContainText('Guest session ready', { timeout: 15000 })
  const guest = await cookie()
  expect(guest?.httpOnly && guest.secure).toBe(true)
  const attempt = await page.request.post('/api/access', {
    headers: { origin: 'https://other.invalid' },
    data: { action: 'host', passcode: 'wrong' },
  })
  expect(attempt.status()).toBe(403)
  const open = () => page.getByRole('button', { name: 'Host a Quiz' }).click()
  await open()
  const panel = page.getByRole('dialog')
  const passcode = panel.getByLabel('Host passcode')
  await passcode.fill('incorrect')
  await passcode.press('Enter')
  await expect(panel.getByRole('alert')).toContainText('incorrect')
  await passcode.fill(secret)
  await passcode.press('Enter')
  await expect(panel.getByText('Hosting unlocked')).toBeVisible()
  const host = await cookie()
  expect(!!host && host.value !== guest?.value).toBe(true)
  await page.reload()
  await open()
  await expect(panel.getByText('Hosting unlocked')).toBeVisible()
  await panel.getByRole('button', { name: 'Forget this device' }).click()
  await expect(passcode).toBeVisible()
  expect(!!(await cookie())).toBe(false)
  if (!host || !guest) throw new Error('Expected guest and host cookies')
  for (const old of [guest, host]) {
    const response = await page.request.post('/api/access', {
      headers: { origin, cookie: `${old.name}=${old.value}` },
      data: { action: 'status' },
    })
    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual({ canHost: false })
  }
})
