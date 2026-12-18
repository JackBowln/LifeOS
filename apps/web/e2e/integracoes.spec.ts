import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Fase 5: rotas de retorno das conexões', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('integracoes'))
  })

  test('retorno incompleto e erro do serviço são explicados sem chamar o backend', async ({
    page,
  }) => {
    await page.goto('/integracoes/spotify/callback')
    await expect(page.getByRole('alert')).toContainText('O retorno do serviço veio incompleto')

    await page.goto('/integracoes/spotify/callback?error=access_denied')
    await expect(page.getByRole('alert')).toContainText('Nada foi conectado')

    await page.goto('/integracoes/youtube/callback')
    await expect(page.getByRole('alert')).toContainText('Serviço desconhecido.')

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações na rota de retorno').toEqual([])
  })

  test('configurações oferece a conexão de cada conta externa', async ({ page }) => {
    await page.goto('/configuracoes')
    await expect(page.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar Last.fm' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Conectar Discogs' })).toBeVisible()
    await expect(page.getByLabel('Usuário no ListenBrainz')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar ListenBrainz' })).toBeVisible()
  })
})
