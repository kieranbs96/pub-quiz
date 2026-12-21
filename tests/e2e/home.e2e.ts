import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('room code entry explains errors, takes a spaced paste and keeps the code out of the URL', async ({
  page,
  context,
}) => {
  await page.route('**/api/access', (route) => route.fulfill({ json: { canHost: false } }))
  await page.route('**/api/rooms', (route) =>
    route.fulfill({ status: 404, json: { error: 'That room isn’t open.' } }),
  )
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  const input = page.getByRole('textbox', { name: 'Room code' })
  await expect(input).toHaveAttribute('inputmode', 'numeric')
  await input.fill('12345Q')
  await input.press('Enter')
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('main').getByRole('alert')).toContainText('six digits')
  await input.fill('1234567')
  await page.getByRole('button', { name: 'Join a Quiz' }).click()
  await expect(input).toHaveValue('1234567')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await page.evaluate(() => navigator.clipboard.writeText('012 345'))
  await input.selectText()
  await input.press('ControlOrMeta+v')
  await expect(input).toHaveValue('012 345')
  await expect(input).not.toHaveAttribute('aria-invalid', 'true')
  await input.press('Enter')
  await expect(page).toHaveURL('/join')
  await expect(page.getByText('Room 012 345')).toBeVisible()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('isn’t open')
})

test('host and settings open by keyboard, close with Escape and restore focus', async ({
  page,
}) => {
  await page.route('**/api/access', (route) => route.fulfill({ json: { canHost: false } }))
  await page.goto('/')
  const host = page.getByRole('button', { name: 'Host a Quiz' })
  await host.focus()
  await host.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('Host a Quiz')
  await expect(dialog.getByRole('link')).toHaveAttribute('href', '/design')
  await page.keyboard.press('Escape')
  await expect(host).toBeFocused()
  await page.getByRole('button', { name: 'Appearance' }).click()
  await dialog.getByRole('checkbox', { name: 'Light mode' }).check()
  await expect(page.locator('[data-theme]')).toHaveAttribute('data-theme', 'light')
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'Appearance' })).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('[data-theme]')).toHaveAttribute('data-theme', 'light')
})

for (const width of [320, 1280]) {
  test(`home fits and passes an axe scan at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(report.violations.map((issue) => issue.id)).toEqual([])
    for (const scale of [100, 200]) {
      await page.addStyleTag({ content: `html{font-size:${scale}%}` })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
    }
  })
}
