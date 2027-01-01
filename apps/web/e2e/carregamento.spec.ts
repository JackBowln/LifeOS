import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

/** Segura as requisições até `soltar`, para ver a tela no meio do carregamento. */
async function segurar(page: Page, url: string): Promise<() => void> {
  let soltar = (): void => {}
  const liberado = new Promise<void>((resolve) => (soltar = resolve))
  await page.route(url, async (route) => {
    await liberado
    await route.continue().catch(() => {}) // a página pode ter desistido da requisição
  })
  return soltar
}

const TELAS = [
  { rota: '/hoje', rotulo: 'Carregando seus dados…', pronto: 'Nada atrasado nem para hoje.' },
  { rota: '/tarefas', rotulo: 'Carregando tarefas…', pronto: 'Vazia' },
  { rota: '/notas', rotulo: 'Carregando notas…', pronto: 'Nenhuma nota ainda' },
  { rota: '/colecoes', rotulo: 'Carregando coleções…', pronto: 'Nenhuma coleção ainda' },
]

test.describe('Carregamento: skeletons e botões ocupados (LIFE-2)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('carga'))
  })

  for (const tela of TELAS) {
    test(`${tela.rota}: mostra o skeleton, não um vazio falso, e some ao carregar`, async ({
      page,
    }) => {
      const soltar = await segurar(page, '**/Listen/channel**')
      await page.goto(tela.rota)
      const status = page.getByRole('status').filter({ hasText: tela.rotulo })
      await expect(status).toHaveCount(1)
      const blocos = page.getByTestId('skeleton').locator('.animate-pulse')
      await expect(blocos.first()).toBeVisible()
      await expect(blocos.first()).toHaveCSS('animation-name', 'none')
      await expect(page.getByText(tela.pronto)).toHaveCount(0)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations, `violações em ${tela.rota}`).toEqual([])

      soltar()
      await expect(page.getByText(tela.pronto).first()).toBeVisible({ timeout: 15_000 })
      await expect(status).toHaveCount(0)
    })
  }

  test('a tela abre mesmo com o script de login do Google parado (LIFE-54)', async ({ page }) => {
    await segurar(page, /apis\.google\.com/)
    await page.goto('/projetos')
    await expect(page.getByRole('heading', { level: 1, name: 'Projetos' })).toBeVisible()
  })

  test('/musica: skeleton do histórico e do Spotify somem ao carregar', async ({ page }) => {
    const soltar = await segurar(page, /(listenBrainzRecent|spotifyPlayback)$/)
    await page.goto('/musica')
    const historico = page
      .getByRole('status')
      .filter({ hasText: 'Carregando histórico de escuta…' })
    const spotify = page.getByRole('status').filter({ hasText: 'Carregando Spotify…' })
    await expect(historico).toHaveCount(1)
    await expect(spotify).toHaveCount(1)
    soltar()
    await expect(page.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Conectar ListenBrainz' })).toBeVisible()
    await expect(page.getByTestId('skeleton')).toHaveCount(0)
  })

  test('salvar pelo Enter: o botão fica ocupado, desabilitado e volta ao normal', async ({
    page,
  }) => {
    await page.goto('/tarefas')
    await page.getByRole('button', { name: 'Nova tarefa', exact: true }).first().click()
    const salvar = page.getByRole('button', { name: 'Adicionar tarefa' })
    await expect(salvar).toBeEnabled()
    const soltar = await segurar(page, '**/Write/channel**')
    await page.locator('#tarefa-titulo').fill('Comprar pão')
    await page.locator('#tarefa-titulo').press('Enter')
    await expect(salvar).toBeDisabled()
    await expect(salvar).toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(1)
    soltar()
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.getByText('Comprar pão').first()).toBeVisible()
  })

  test('conectar: o botão do Spotify fica ocupado até a resposta', async ({ page }) => {
    await page.goto('/musica')
    const conectar = page.getByRole('button', { name: 'Conectar Spotify' })
    await expect(conectar).toBeEnabled()
    let soltar = (): void => {}
    const liberado = new Promise<void>((resolve) => (soltar = resolve))
    await page.route('**/startIntegrationAuth', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      await liberado
      await route.abort()
    })
    await conectar.click()
    await expect(conectar).toBeDisabled()
    await expect(conectar).toHaveAttribute('aria-busy', 'true')
    soltar()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(conectar).toBeEnabled()
  })
})
