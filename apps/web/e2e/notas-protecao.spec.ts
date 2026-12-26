import { expect, test } from '@playwright/test'
import { abrirNota, novaNota, responder, signUpAndEnter, uniqueEmail, verNotas } from './fixtures'

/** Proteção do texto das notas (docs/PROMPT_EVOLUCAO_LIFEOS.md, seção 1). */
test.describe('Notas: proteção do texto', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('notas-protecao'))
  })

  test('salva sozinha depois de digitar, sem clicar em salvar', async ({ page }) => {
    await novaNota(page)
    await page.locator('#nota-titulo').fill('Salvamento automático')
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/, { timeout: 15_000 })
    await verNotas(page)
    await expect(page.getByRole('heading', { name: /Notas \(1\)/ })).toBeVisible()
  })

  test('Ctrl/Cmd+S salva na hora', async ({ page }) => {
    await novaNota(page)
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
    await page.locator('#nota-titulo').fill('Atalho de salvar')
    await page.keyboard.press('ControlOrMeta+s')
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
  })

  test('trocar de nota com texto pendente não perde o texto', async ({ page }) => {
    await novaNota(page)
    await page.locator('#nota-titulo').fill('Primeira')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    await page.locator('#nota-corpo').fill('Texto digitado antes de trocar')
    await novaNota(page)
    await abrirNota(page, 'Primeira')
    await expect(page.locator('#nota-corpo')).toHaveText('Texto digitado antes de trocar')
  })

  test('texto não salvo sobrevive a recarregar a página', async ({ page }) => {
    await novaNota(page)
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
    // Bloqueia só a gravação na conta: a leitura continua, e a cópia deste dispositivo é o que sobra.
    await page.route('**/documents:commit*', (route) => route.abort())
    await page.locator('#nota-titulo').fill('Sem conexão')
    await page.locator('#nota-corpo').fill('Escrito antes de recarregar')
    await page.reload()

    // A nota ainda não existe na conta: a cópia deste dispositivo abre sozinha.
    await expect(page.locator('#nota-titulo')).toHaveValue('Sem conexão')
    await page.unroute('**/documents:commit*')
    // Com a gravação liberada de novo, o botão volta a ficar disponível.
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled({
      timeout: 20_000,
    })
    await expect(page.locator('#nota-corpo')).toHaveText('Escrito antes de recarregar')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
    await verNotas(page)
    await expect(page.getByRole('heading', { name: /Notas \(1\)/ })).toBeVisible()
  })

  test('voltar do aparelho fecha a nota, salva e devolve a lista na mesma posição (LIFE-101)', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/notas')
    // Sem nota escolhida, nenhum formulário vazio.
    await expect(page.locator('#nota-titulo')).toBeHidden()
    for (let n = 1; n <= 12; n += 1) {
      await novaNota(page)
      await page.locator('#nota-titulo').fill(`Nota ${n}`)
      await page.getByRole('button', { name: 'Salvar agora' }).click()
      await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
    }
    await page.goto('/notas')
    const primeira = page.getByRole('button', { name: 'Abrir nota Nota 1', exact: true })
    await primeira.scrollIntoViewIfNeeded()
    const rolagem = await page.evaluate(() => window.scrollY)
    await primeira.click()
    await expect(page.locator('#nota-titulo')).toHaveValue('Nota 1')
    await expect(page.locator('#notas-busca')).toBeVisible({ visible: !isMobile })
    if (isMobile) expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await page.goBack()
    await expect(page).toHaveURL(/\/notas$/)
    await expect(page.locator('#nota-titulo')).toBeHidden()
    await expect(primeira).toBeFocused()
    if (isMobile) expect(rolagem).toBeGreaterThan(0)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(rolagem)

    await primeira.click()
    await page.locator('#nota-corpo').fill('Digitado e não salvo')
    await expect(page.getByTestId('nota-estado')).toHaveText(/não enviadas/)
    await page.goBack()
    await expect(page.locator('#nota-titulo')).toBeHidden()

    // Trocar de nota e voltar à primeira: o texto foi para a conta.
    await abrirNota(page, 'Nota 2')
    await expect(page.locator('#nota-titulo')).toHaveValue('Nota 2')
    await abrirNota(page, 'Nota 1')
    await expect(page.locator('#nota-corpo')).toHaveText('Digitado e não salvo')

    // A nota aberta continua aberta ao recarregar, com o texto da conta.
    await page.reload()
    await expect(page.locator('#nota-titulo')).toHaveValue('Nota 1')
    await expect(page.locator('#nota-corpo')).toHaveText('Digitado e não salvo')
  })

  test('duas abas: conflito preserva as duas versões e nada é sobrescrito', async ({
    page,
    browserName,
  }) => {
    // No CI, no Firefox, a segunda aba do mesmo contexto não recebe a nota criada pela primeira.
    // Não reproduzimos localmente (o Firefox não abre neste macOS). Pendência registrada no ADR-082.
    test.skip(browserName === 'firefox', 'Firefox: segunda aba não vê a nota (ADR-082)')
    await novaNota(page)
    await page.locator('#nota-titulo').fill('Plano compartilhado')
    await page.locator('#nota-corpo').fill('versão inicial')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    const other = await page.context().newPage()
    await other.goto('/notas')
    await abrirNota(other, 'Plano compartilhado')
    await other.locator('#nota-corpo').fill('mudança na outra aba')
    await other.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(other.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    // Esta aba ainda tem a versão antiga: a gravação precisa ser recusada.
    await page.locator('#nota-corpo').fill('mudança nesta aba')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText('Conflito')
    await expect(page.getByRole('alert').filter({ hasText: 'Conflito' })).toBeVisible()

    await page.getByRole('button', { name: 'Usar a versão salva' }).click()
    await expect(page.locator('#nota-corpo')).toHaveText('mudança na outra aba')

    // A versão desta aba continua disponível para restaurar.
    const banner = page.getByRole('region', { name: 'Rascunhos neste dispositivo' })
    await banner.getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.locator('#nota-corpo')).toHaveText('mudança nesta aba')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
  })

  test('sair com rascunho pendente avisa; confirmar apaga a cópia deste dispositivo', async ({
    page,
  }) => {
    await novaNota(page)
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
    await page.route('**/documents:commit*', (route) => route.abort())
    await page.locator('#nota-titulo').fill('Pendente ao sair')
    await page.goto('/configuracoes?grupo=conta')

    const copies = () =>
      page.evaluate(
        () =>
          Object.keys(localStorage).filter((key) => key.startsWith('lifeos.notas.rascunho.v1:'))
            .length,
      )
    expect(await copies()).toBe(1)

    await page.getByRole('button', { name: 'Sair da conta' }).click()
    await responder(page, 'Cancelar')
    await expect(page.getByRole('button', { name: 'Sair da conta' })).toBeVisible()
    expect(await copies()).toBe(1)

    await page.getByRole('button', { name: 'Sair da conta' }).click()
    await responder(page, 'Sair e apagar')
    await expect(page).toHaveURL(/\/entrar/)
    expect(await copies()).toBe(0)
  })
})
