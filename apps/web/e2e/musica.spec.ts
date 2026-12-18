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

  test('Spotify sem conexão oferece conectar, sem chamar o serviço externo', async ({ page }) => {
    await page.goto('/musica')
    await expect(page.getByRole('heading', { name: 'Spotify', level: 2 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pausar' })).toHaveCount(0)
    await expect(page.getByText('Você é levado ao Spotify para confirmar')).toBeVisible()
  })

  test('Hoje mostra o widget de música com o Spotify desconectado', async ({ page }) => {
    await page.goto('/hoje')
    const widget = page.getByTestId('widget-musica')
    await expect(widget).toBeVisible()
    await expect(widget.getByText('Spotify não conectado.')).toBeVisible()
    await expect(widget.getByRole('link', { name: 'Abrir Música' })).toHaveAttribute(
      'href',
      '/musica',
    )
  })

  test('Configurações: Spotify desconectado mostra conectar e nenhum controle de desconexão', async ({
    page,
  }) => {
    await page.goto('/configuracoes')
    const section = page.locator('section[aria-labelledby="spotify-titulo"]')
    await expect(section.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(section.getByRole('button', { name: 'Desconectar Spotify' })).toHaveCount(0)
  })
})
