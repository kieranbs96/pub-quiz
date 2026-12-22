import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const origin = 'http://127.0.0.1:3179'
const axe = async (page: Page) =>
  (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  ).violations.map((v) => v.id)
const view = async (page: Page) =>
  (await page.request.post('/api/rooms', { headers: { origin }, data: { action: 'view' } })).json()

async function joinTeam(context: BrowserContext, code: string, name: string) {
  const page = await context.newPage()
  await page.goto('/')
  await page.getByLabel('Room code').fill(code)
  await page.getByRole('button', { name: 'Join a Quiz' }).click()
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: 'Join as team' }).click()
  await expect(page).toHaveURL('/room')
  return page
}

// Answer whichever type the question is: text and number boxes accept "42"; choices take the first.
async function answer(page: Page, index: number) {
  const card = page.locator('article').nth(index)
  if (await card.getByRole('textbox').count()) await card.getByRole('textbox').fill('42')
  else await card.getByRole('radio').first().check()
  await expect(card.getByText('Saved', { exact: true })).toBeVisible({ timeout: 10_000 })
}

test('development: release, autosave, late entry, countdown, strict close and rounds', async ({
  browser,
}) => {
  test.skip(process.env.TEST_DEVELOPMENT_ACCESS !== '1', 'Requires the isolated development branch')
  test.setTimeout(180_000)
  const secret = process.env.HOST_PASSCODE
  if (!secret) throw new Error('Missing temporary test passcode')
  const fresh = () => browser.newContext({ baseURL: origin })
  const contexts = [await fresh(), await fresh(), await fresh(), await fresh(), await fresh()]
  const [hostContext, teamContext, slowContext, lateContext, tvContext] = contexts as [
    BrowserContext,
    BrowserContext,
    BrowserContext,
    BrowserContext,
    BrowserContext,
  ]
  await slowContext.route(/ably/, (route) => route.abort())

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
  const { code, invite } = (await view(host)).view

  const team = await joinTeam(teamContext, code, 'Live Owls')
  const slow = await joinTeam(slowContext, code, 'Slow Badgers')
  const tv = await tvContext.newPage()
  await tv.goto(`/join#${invite}`)
  await tv.getByRole('button', { name: 'Join as display' }).click()
  await expect(host.getByText('Slow Badgers', { exact: true })).toBeVisible({ timeout: 10_000 })

  await host.getByRole('button', { name: 'Start quiz' }).click()
  await expect(host.getByRole('heading', { name: 'Quiz', level: 1 })).toBeVisible()
  await expect(team.getByText('Get ready').first()).toBeVisible({ timeout: 10_000 })
  // Joker: a private choice; the host only learns that a team has decided.
  await team.getByRole('radio', { name: /^Round 2:/ }).check()
  await expect(host.getByText(/Jokers decided: 1 of/)).toBeVisible({ timeout: 10_000 })
  expect(JSON.stringify((await view(host)).view.game.host.jokers)).not.toMatch(/reserved|"round"/)
  expect((await view(team)).view.game.questions).toEqual([])

  await host.getByRole('button', { name: 'Release first question' }).click()
  await expect(team.locator('article')).toHaveCount(1, { timeout: 10_000 })
  const released = (await view(team)).view.game
  expect(released.questions).toHaveLength(1)
  expect(JSON.stringify(released.questions)).not.toMatch(
    /"answer"|"explanation"|"source"|"acceptedAnswers"/,
  )
  await answer(team, 0)
  await team.reload()
  await expect(team.locator('article').first().getByText('Saved', { exact: true })).toBeVisible()
  expect(await axe(team)).toEqual([])

  await host.getByRole('button', { name: 'Release question 2' }).click()
  await expect(slow.locator('article')).toHaveCount(2, { timeout: 15_000 })
  await answer(slow, 1)
  // Regression: a refresh straight after typing must not drop the pending debounced save.
  let typed = team
    .locator('article')
    .filter({ has: team.getByRole('textbox') })
    .first()
  for (let n = 3; !(await typed.count()) && n <= 10; n++) {
    await host.getByRole('button', { name: `Release question ${n}` }).click()
    await expect(team.locator('article')).toHaveCount(n, { timeout: 10_000 })
    typed = team
      .locator('article')
      .filter({ has: team.getByRole('textbox') })
      .first()
  }
  await typed.getByRole('textbox').fill('7')
  await host.getByRole('button', { name: 'Pause' }).click()
  await host.getByRole('button', { name: 'Resume quiz' }).click()
  await expect(typed.getByText('Saved', { exact: true })).toBeVisible({ timeout: 10_000 })
  // Nothing beyond the released questions, and no team chosen by the client.
  const ahead = await team.request.post('/api/rooms', {
    headers: { origin },
    data: { action: 'answer', round: 0, position: 14, value: 'x', seq: Date.now() },
  })
  expect(ahead.status()).toBe(409)

  // Late arrival waits for approval, then answers an open question.
  const late = await lateContext.newPage()
  await late.goto('/')
  await late.getByLabel('Room code').fill(code)
  await late.getByRole('button', { name: 'Join a Quiz' }).click()
  await late.getByLabel('Team name').fill('Late Llamas')
  await late.getByRole('button', { name: 'Join as team' }).click()
  await expect(late.getByRole('heading', { name: 'Almost in' })).toBeVisible()
  await host.getByRole('button', { name: 'Admit Late Llamas' }).click()
  const releasedCount = (await view(host)).view.game.visible
  await expect(late.locator('article')).toHaveCount(releasedCount, { timeout: 10_000 })
  await answer(late, 0)

  await expect(tv.getByText('Round 1 of 2')).toBeVisible({ timeout: 10_000 })
  await expect(tv.locator('article')).toHaveCount(0)
  expect(await axe(host)).toEqual([])

  await host.getByRole('button', { name: '30-second last call' }).click()
  await expect(team.getByText(/Last call: \d+ seconds left/).first()).toBeVisible({
    timeout: 10_000,
  })
  // The number itself must be sane, not just the wording.
  const lastCall = await team
    .getByText(/Last call: \d+ seconds left/)
    .first()
    .innerText()
  expect(Number(/\d+/.exec(lastCall)?.[0])).toBeLessThanOrEqual(30)
  await host.getByRole('button', { name: 'Cancel countdown' }).click()
  await host.getByRole('button', { name: 'Close round now' }).click()
  await host.getByRole('button', { name: 'Close now anyway' }).click()
  await expect(team.getByText('Answers are locked. Marking comes next.').first()).toBeVisible({
    timeout: 15_000,
  })
  // Once locked, the sheet is replaced by revealed answers: nothing left to edit.
  await expect(team.getByRole('textbox')).toHaveCount(0)
  await expect(team.locator('article').getByRole('radio')).toHaveCount(0)
  const afterLock = await team.request.post('/api/rooms', {
    headers: { origin },
    data: { action: 'answer', round: 0, position: 0, value: null, seq: Date.now() },
  })
  expect(afterLock.status()).toBe(409)

  // Reveal one, then the rest; each team sees its own mark with a text label.
  await host.getByRole('button', { name: 'Reveal answer 1' }).click()
  await expect(team.getByRole('heading', { name: 'Answers' })).toBeVisible({ timeout: 10_000 })
  await expect(team.getByText(/^(Correct|Incorrect|No answer|Under review)$/).first()).toBeVisible()
  expect(await axe(team)).toEqual([])
  await host.getByRole('button', { name: 'Reveal all answers' }).click()
  const review = (await view(host)).view.game.host.review
  // Settle anything uncertain so results can be shown.
  for (const group of review.groups)
    await host.request.post('/api/rooms', {
      headers: { origin },
      data: { action: 'rule', position: group.position, group: group.group, correct: true },
    })
  await host.getByRole('button', { name: 'Show round results' }).click()
  await expect(team.getByText('Round 1 results').first()).toBeVisible({ timeout: 10_000 })
  await expect(host.getByRole('table', { name: 'Round 1 results' })).toBeVisible()
  await host.getByRole('button', { name: 'Start round 2' }).click()
  await expect(team.getByText('Round 2 of 2')).toBeVisible({ timeout: 10_000 })
  await host.getByRole('button', { name: 'Release first question' }).click()
  await host.getByRole('button', { name: 'Close round now' }).click()
  await host.getByRole('button', { name: 'Close now anyway' }).click()
  await host.getByRole('button', { name: 'Reveal all answers' }).click({ timeout: 15_000 })
  await host.getByRole('button', { name: 'Show round results' }).click()
  await expect(team.getByText('Doubling Round 2.').first()).toBeVisible({ timeout: 10_000 })
  await host.getByRole('button', { name: 'Finish quiz' }).click()
  await expect(host.getByRole('heading', { name: 'Results', level: 1 })).toBeVisible({
    timeout: 10_000,
  })

  await host.request.post('/api/rooms', { headers: { origin }, data: { action: 'close' } })
  for (const context of contexts) {
    await context.request.post('/api/access', { headers: { origin }, data: { action: 'forget' } })
    await context.close()
  }
})
