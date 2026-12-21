import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function audit(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })),
  ).toEqual([])
}

test('keyboard settings persist, but the audience preview stays dark and anonymous', async ({
  page,
}) => {
  await page.goto('/design')
  const surface = page.locator('[data-theme]').first()
  await expect(surface).toHaveAttribute('data-theme', 'dark')
  await audit(page)
  const light = page.getByRole('checkbox', { name: 'Light mode' })
  await light.focus()
  await page.keyboard.press('Space')
  await expect(surface).toHaveAttribute('data-theme', 'light')
  await audit(page)
  for (const name of ['High contrast', 'Larger questions and answers', 'Reduce motion']) {
    await page.getByRole('checkbox', { name }).check()
  }
  await page.reload()
  await expect(light).toBeChecked()
  await expect(surface).toHaveAttribute('data-contrast', 'high')
  await expect(surface).toHaveAttribute('data-motion', 'reduced')
  await audit(page)
  await page.getByRole('radio', { name: 'Ottawa' }).check()
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.getByRole('button', { name: 'TV preview' }).click()
  await expect(page.locator('[data-display]')).toHaveCSS('color-scheme', 'dark')
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByText('Ottawa')).toBeVisible()
  await audit(page)
  await page.getByRole('button', { name: 'Player preview' }).click()
  await expect(page.getByRole('radio', { name: 'Ottawa' })).toBeChecked()
  await page.getByRole('button', { name: 'Reset settings' }).click()
  await expect(light).not.toBeChecked()
})

test('keyboard navigation, save feedback and visible focus under reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/design')
  const first = page.getByRole('radio').first()
  await first.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio').nth(1)).toBeChecked()
  await page.keyboard.press('Tab')
  const submit = page.getByRole('button', { name: 'Check answer' })
  await expect(submit).toBeFocused()
  await expect(submit).not.toHaveCSS('outline-style', 'none')
  await expect(submit).toHaveCSS('transition-duration', '0s')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('Ottawa')
})

test('forced colours and denied storage still allow temporary preferences', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/design')
  const larger = page.getByRole('checkbox', { name: 'Larger questions and answers' })
  await larger.check()
  await expect(larger).toBeChecked()
  await expect(page.getByText(/Storage unavailable/)).toBeVisible()
  await page.reload()
  await expect(larger).not.toBeChecked()
})

for (const width of [320, 768, 1440]) {
  test(`no horizontal overflow at ${width}px with enlarged text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/design')
    await page.getByRole('checkbox', { name: 'Larger questions and answers' }).check()
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  })
}
