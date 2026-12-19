import { expect, test } from '@playwright/test'
import { signUpAndEnter, uniqueEmail } from './fixtures'

/** Proteção do texto das notas (docs/PROMPT_EVOLUCAO_LIFEOS.md, seção 1). */
test.describe('Notas: proteção do texto', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('notas-protecao'))
  })

  test('salva sozinha depois de digitar, sem clicar em salvar', async ({ page }) => {
    await page.goto('/notas')
    await page.locator('#nota-titulo').fill('Salvamento automático')
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/, { timeout: 15_000 })
    await expect(page.getByRole('heading', { name: /Notas \(1\)/ })).toBeVisible()
  })

  test('Ctrl/Cmd+S salva na hora', async ({ page }) => {
    await page.goto('/notas')
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
    await page.locator('#nota-titulo').fill('Atalho de salvar')
    await page.keyboard.press('ControlOrMeta+s')
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
  })

  test('trocar de nota com texto pendente não perde o texto', async ({ page }) => {
    await page.goto('/notas')
    await page.locator('#nota-titulo').fill('Primeira')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    await page.locator('#nota-corpo').fill('Texto digitado antes de trocar')
    await page.getByRole('button', { name: 'Nova nota' }).click()
    await page.getByRole('button', { name: 'Abrir nota Primeira' }).click()
    await expect(page.locator('#nota-corpo')).toHaveValue('Texto digitado antes de trocar')
  })

  test('texto não salvo sobrevive a recarregar a página', async ({ page }) => {
    await page.goto('/notas')
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
    // Bloqueia só a gravação na conta: a leitura continua, e a cópia deste dispositivo é o que sobra.
    await page.route(/google\.firestore\.v1\.Firestore\/Commit/, (route) => route.abort())
    await page.locator('#nota-titulo').fill('Sem conexão')
    await page.locator('#nota-corpo').fill('Escrito antes de recarregar')
    await page.reload()

    const banner = page.getByRole('region', { name: 'Rascunhos neste dispositivo' })
    await expect(banner).toContainText('Sem conexão')
    await page.unroute(/google\.firestore\.v1\.Firestore\/Commit/)
    // Com a gravação liberada de novo, o botão volta a ficar disponível.
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled({
      timeout: 20_000,
    })

    await banner.getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.locator('#nota-corpo')).toHaveValue('Escrito antes de recarregar')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
    await expect(page.getByRole('heading', { name: /Notas \(1\)/ })).toBeVisible()
  })

  test('duas abas: conflito preserva as duas versões e nada é sobrescrito', async ({
    page,
    browserName,
  }) => {
    // No CI, no Firefox, a segunda aba do mesmo contexto não recebe a nota criada pela primeira.
    // Não reproduzimos localmente (o Firefox não abre neste macOS). Pendência registrada no ADR-082.
    test.skip(browserName === 'firefox', 'Firefox: segunda aba não vê a nota (ADR-082)')
    await page.goto('/notas')
    await page.locator('#nota-titulo').fill('Plano compartilhado')
    await page.locator('#nota-corpo').fill('versão inicial')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    const other = await page.context().newPage()
    await other.goto('/notas')
    await other.getByRole('button', { name: 'Abrir nota Plano compartilhado' }).click()
    await other.locator('#nota-corpo').fill('mudança na outra aba')
    await other.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(other.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    // Esta aba ainda tem a versão antiga: a gravação precisa ser recusada.
    await page.locator('#nota-corpo').fill('mudança nesta aba')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText('Conflito')
    await expect(page.getByRole('alert').filter({ hasText: 'Conflito' })).toBeVisible()

    await page.getByRole('button', { name: 'Usar a versão salva' }).click()
    await expect(page.locator('#nota-corpo')).toHaveValue('mudança na outra aba')

    // A versão desta aba continua disponível para restaurar.
    const banner = page.getByRole('region', { name: 'Rascunhos neste dispositivo' })
    await banner.getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.locator('#nota-corpo')).toHaveValue('mudança nesta aba')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
  })

  test('sair com rascunho pendente avisa; confirmar apaga a cópia deste dispositivo', async ({
    page,
  }) => {
    await page.goto('/notas')
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
    await page.route(/google\.firestore\.v1\.Firestore\/Commit/, (route) => route.abort())
    await page.locator('#nota-titulo').fill('Pendente ao sair')
    await page.goto('/configuracoes')

    const copies = () =>
      page.evaluate(
        () =>
          Object.keys(localStorage).filter((key) => key.startsWith('lifeos.notas.rascunho.v1:'))
            .length,
      )
    expect(await copies()).toBe(1)

    page.once('dialog', (dialog) => dialog.dismiss())
    await page.getByRole('button', { name: 'Sair da conta' }).click()
    await expect(page.getByRole('button', { name: 'Sair da conta' })).toBeVisible()
    expect(await copies()).toBe(1)

    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Sair da conta' }).click()
    await expect(page).toHaveURL(/\/entrar/)
    expect(await copies()).toBe(0)
  })
})
