import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const origin = 'http://127.0.0.1:3179'
const axe = async (page: Page) =>
  (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  ).violations.map((v) => v.id)
const post = (page: Page, data: object) =>
  page.request.post('/api/rooms', { headers: { origin }, data })
const view = async (page: Page) => (await (await post(page, { action: 'view' })).json()).view

test('development: a tied finish goes to a sealed tie-break, then a host-paced ceremony', async ({
  browser,
}) => {
  test.skip(process.env.TEST_DEVELOPMENT_ACCESS !== '1', 'Requires the isolated development branch')
  test.setTimeout(150_000)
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
  await team.getByLabel('Team name').fill('Tied Turtles')
  await team.getByRole('button', { name: 'Join as team' }).click()
  await expect(team).toHaveURL('/room')
  const tv = await tvContext.newPage()
  await tv.emulateMedia({ reducedMotion: 'reduce' })
  await tv.goto(`/join#${invite}`)
  await tv.getByRole('button', { name: 'Join as display' }).click()

  // Nobody answers, so both teams finish on zero: joint leaders.
  await host.getByRole('button', { name: 'Start quiz' }).click()
  await host.getByRole('button', { name: 'Release first question' }).click()
  await host.getByRole('button', { name: 'Close round now' }).click()
  await host.getByRole('button', { name: 'Close now anyway' }).click()
  await host.getByRole('button', { name: 'Reveal all answers' }).click({ timeout: 15_000 })
  await host.getByRole('button', { name: 'Show round results' }).click()
  await expect(host.getByRole('table', { name: 'Round 1 results' })).toBeVisible({
    timeout: 10_000,
  })
  await host.getByRole('button', { name: 'End quiz early' }).click()
  await host.getByRole('button', { name: 'Finish now' }).click()
  await expect(team.getByRole('heading', { name: 'Tie-break' })).toBeVisible({ timeout: 10_000 })

  await host.getByRole('button', { name: 'Start tie-break' }).click()
  // With every draft already used in this room, Q96 offers joint winners instead. Both paths
  // are valid; the sealed-guess path is also covered against Postgres by the integration tests.
  const guessBox = team.getByLabel(/Your guess/)
  const exhausted = host.getByRole('main').getByRole('alert').filter({ hasText: 'joint winners' })
  const shared = await Promise.race([
    guessBox.waitFor({ timeout: 10_000 }).then(() => false),
    exhausted.waitFor({ timeout: 10_000 }).then(() => true),
  ])
  if (shared) {
    await host.getByRole('button', { name: 'Declare joint winners' }).click()
    await host.getByRole('button', { name: 'Yes, declare joint winners' }).click()
  } else {
    await guessBox.fill('100')
    await team.getByRole('button', { name: 'Submit guess' }).click()
    await expect(team.getByText('Your sealed guess: 100')).toBeVisible({ timeout: 10_000 })
    // Guesses stay sealed from everyone else until resolved.
    expect(JSON.stringify((await view(tv)).game.finale)).not.toContain('100')
    expect(await axe(team)).toEqual([])
    await host.getByLabel(/Your guess/).fill('99999999')
    await host.getByRole('button', { name: 'Submit guess' }).click()
    await host.getByRole('button', { name: 'Reveal the result' }).click({ timeout: 10_000 })
  }

  await expect(team.getByRole('heading', { name: 'Final results' })).toBeVisible({
    timeout: 10_000,
  })
  if (shared) {
    // Joint winners are revealed together in a single step (Q98).
    await host.getByRole('button', { name: 'Reveal the joint winners' }).click()
  } else {
    await host.getByRole('button', { name: 'Reveal the next place' }).click()
    await expect(
      tv.getByRole('list', { name: 'Places revealed so far' }).getByRole('listitem'),
    ).toHaveCount(1, { timeout: 10_000 })
    await host.getByRole('button', { name: 'Reveal the winner' }).click()
  }
  const title = shared ? 'Joint winners' : 'Winner'
  await expect(team.getByRole('heading', { name: title })).toBeVisible({ timeout: 10_000 })
  await expect(tv.getByRole('heading', { name: title })).toBeVisible({ timeout: 10_000 })
  // Same totals on every screen.
  const totals = async (page: Page) =>
    ((await view(page)).game.finale.revealed as { total: number }[]).map((p) => p.total)
  expect(await totals(team)).toEqual(await totals(tv))
  const winners = (await view(tv)).game.finale.winners as string[]
  expect(winners).toContain((await view(team)).you.teamId)
  expect(winners).toHaveLength(shared ? 2 : 1)
  expect(await axe(tv)).toEqual([])

  await host.getByRole('button', { name: 'Close room' }).click()
  await host.getByRole('button', { name: 'Close room for everyone' }).click()
  await expect(team.getByRole('heading', { level: 1 })).toContainText('closed', { timeout: 10_000 })
  for (const context of contexts) {
    await context.request.post('/api/access', { headers: { origin }, data: { action: 'forget' } })
    await context.close()
  }
})
