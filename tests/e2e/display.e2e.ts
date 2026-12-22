import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const origin = 'http://127.0.0.1:3179'
const axe = async (page: Page) =>
  (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  ).violations.map((v) => v.id)
const post = (page: Page, data: object) =>
  page.request.post('/api/rooms', { headers: { origin }, data })
// A TV cannot scroll: content must fit at 1080p and at 4K.
async function fits(page: Page) {
  for (const [width, height] of [
    [1920, 1080],
    [3840, 2160],
  ] as const) {
    await page.setViewportSize({ width, height })
    const overflow = await page.evaluate(() => {
      const main = document.querySelector('main')
      return main ? main.scrollHeight - main.clientHeight : 0
    })
    expect(overflow, `${width}x${height}`).toBeLessThanOrEqual(1)
  }
}
const view = async (page: Page) => (await (await post(page, { action: 'view' })).json()).view

test('development: the TV follows the host, stays private and cannot change anything', async ({
  browser,
}) => {
  test.skip(process.env.TEST_DEVELOPMENT_ACCESS !== '1', 'Requires the isolated development branch')
  test.setTimeout(120_000)
  const secret = process.env.HOST_PASSCODE
  if (!secret) throw new Error('Missing temporary test passcode')
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext({ baseURL: origin })))
  const [hostContext, teamContext, tvContext] = contexts as [
    (typeof contexts)[0],
    (typeof contexts)[0],
    (typeof contexts)[0],
  ]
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
  const { code, invite } = await view(host)

  const team = await teamContext.newPage()
  await team.goto('/')
  await team.getByLabel('Room code').fill(code)
  await team.getByRole('button', { name: 'Join a Quiz' }).click()
  await team.getByLabel('Team name').fill('Screen Testers')
  await team.getByRole('button', { name: 'Join as team' }).click()
  await expect(team).toHaveURL('/room')
  const tv = await tvContext.newPage()
  await tv.goto(`/join#${invite}`)
  await tv.getByRole('button', { name: 'Join as display' }).click()
  await expect(tv.getByText('Screen Testers', { exact: true })).toBeVisible({ timeout: 10_000 })

  await host.getByRole('button', { name: 'Start quiz' }).click()
  await expect(tv.getByText('The host will release the first question shortly.')).toBeVisible({
    timeout: 10_000,
  })
  await host.getByRole('button', { name: 'Release first question' }).click()
  await expect(team.locator('article')).toHaveCount(1, { timeout: 10_000 })
  const prompt = (await view(team)).game.questions[0].prompt as string
  await expect(tv.getByRole('heading', { name: prompt })).toBeVisible({ timeout: 10_000 })
  await expect(tv.getByText('Question 1 of 10')).toBeVisible()
  // Nothing private reaches the screen before a reveal.
  const before = JSON.stringify((await view(tv)).game)
  expect(before).not.toMatch(/"answer"|"explanation"|"sheet"|"host"|"mark"|"source"|"teamId"/)
  expect(await axe(tv)).toEqual([])
  await fits(tv)

  // Every write from the display is refused, whatever it claims to be.
  for (const data of [
    { action: 'answer', round: 0, position: 0, value: 'x', seq: 1 },
    { action: 'play', command: 'present' },
    { action: 'play', command: 'end', discard: true },
    { action: 'finish', finished: true },
    { action: 'joker', round: 1 },
    { action: 'vote', position: 0, accept: true },
    { action: 'rule', position: 0, group: 'x', correct: true },
    { action: 'override', position: 0, change: { voided: true } },
    { action: 'admit', teamId: crypto.randomUUID(), accept: true },
    { action: 'start' },
    { action: 'ready', ready: true },
    { action: 'ballot', position: 0 },
    { action: 'entry', locked: true },
    { action: 'remove', teamId: crypto.randomUUID() },
    { action: 'close' },
    { action: 'team', team: { name: 'Hijack', emoji: '🦉', colour: 'mint' } },
    { action: 'react', emoji: '🦉' },
  ])
    expect((await post(tv, data)).status(), JSON.stringify(data)).toBeGreaterThanOrEqual(400)

  // Release the rest of the round so a full 'reveal all' is checked for fit.
  for (let i = 1; i < 10; i++) await post(host, { action: 'play', command: 'present' })
  await expect(host.getByText('10 of 10 questions released').first()).toBeVisible({
    timeout: 10_000,
  })
  await expect(host.getByRole('button', { name: 'Close round now' })).toBeVisible()
  await host.getByRole('button', { name: 'Close round now' }).click()
  const anyway = host.getByRole('button', { name: 'Close now anyway' })
  if (await anyway.count()) await anyway.click()
  await host.getByRole('button', { name: 'Reveal answer 1' }).click({ timeout: 15_000 })
  await expect
    .poll(async () => (await view(tv)).game.display.reveals.length, { timeout: 10_000 })
    .toBe(1)
  const shown = (await view(tv)).game.display.reveals[0]
  expect(shown.prompt).toBe(prompt)
  await expect(tv.getByText(shown.answer, { exact: true })).toBeVisible({ timeout: 10_000 })
  expect(JSON.stringify((await view(tv)).game)).not.toMatch(/"mark"|"sheet"|"host"/)

  await host.getByRole('button', { name: 'Reveal all answers' }).click()
  await expect(tv.getByRole('list', { name: 'Earlier answers' }).getByRole('listitem')).toHaveCount(
    9,
    {
      timeout: 10_000,
    },
  )
  await fits(tv)
  await tv.setViewportSize({ width: 1920, height: 1080 })
  const pending = (await view(host)).game.host.review.groups as {
    position: number
    group: string
  }[]
  for (const g of pending)
    await post(host, { action: 'rule', position: g.position, group: g.group, correct: true })
  await host.getByRole('button', { name: 'Show round results' }).click()
  await expect(tv.getByRole('table', { name: 'After round 1' })).toBeVisible({ timeout: 10_000 })
  await expect(tv.getByRole('rowheader', { name: /Screen Testers/ })).toBeVisible()
  expect(await axe(tv)).toEqual([])
  await fits(tv)

  await post(host, { action: 'close' })
  for (const context of contexts) {
    await context.request.post('/api/access', { headers: { origin }, data: { action: 'forget' } })
    await context.close()
  }
})
