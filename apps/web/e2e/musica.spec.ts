import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Fase 5: música pelo ListenBrainz', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('musica'))
  })

  test('sem conta conectada, a página pede o usuário público e não guarda nada', async ({
    page,
  }) => {
    await page.goto('/musica')
    await expect(page.getByRole('heading', { name: 'Música', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Conectar ListenBrainz' })).toBeVisible()
    await expect(page.locator('#musica-usuario')).toBeVisible()

    await page.getByRole('button', { name: 'Conectar ListenBrainz' }).click()
    await expect(page.getByText('Informe o usuário do ListenBrainz.')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
  })
})
