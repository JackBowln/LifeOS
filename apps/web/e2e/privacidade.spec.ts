import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('a política de privacidade abre sem login, no claro e no escuro', async ({ page }) => {
  await page.goto('/privacidade.html')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Política de privacidade do LifeOS',
  )
  await expect(page.getByRole('heading', { name: 'Dados do Google' })).toBeVisible()
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations).toEqual([])
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
