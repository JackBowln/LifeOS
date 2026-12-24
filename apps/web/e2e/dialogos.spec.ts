import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, aviso, responder, signUpAndEnter, uniqueEmail } from './fixtures'

/** Diálogo, aviso com Desfazer e folha (ADR-132, LIFE-97). */
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('dialogos'))
})

const folha = (page: Page) => page.getByRole('dialog', { name: /(Novo|Editar) documento/ })
const pergunta = (page: Page) => page.getByRole('alertdialog')
const titulo = (page: Page) => page.getByLabel('Título', { exact: true })

async function conferir(page: Page, nome: string): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.waitForFunction(
      (dark) =>
        document.documentElement.classList.contains('dark') === dark &&
        // No Firefox, transição dentro de um <details> fechado nunca termina: só conta o que se vê.
        document
          .getAnimations()
          .every(
            ({ playState, effect }) =>
              playState !== 'running' || !(effect as KeyframeEffect).target?.checkVisibility(),
          ),
      colorScheme === 'dark',
    )
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações em ${nome}, tema ${colorScheme}`).toEqual([])
    if (process.env.CAPTURA)
      await page.screenshot({
        path: `${process.env.CAPTURA}/l97-${nome}-${colorScheme}-${test.info().project.name}.png`,
      })
  }
}

/** Sem recarregar, para haver tela anterior no histórico do app. */
async function irParaDocumentos(page: Page): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Buscar ou executar ação' }))
  await page.keyboard.type('Documentos')
  await page
    .getByRole('option', { name: /Documentos/ })
    .first()
    .click()
  await expect(page).toHaveURL(/\/documentos$/)
}

async function novaFolha(page: Page): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Novo documento' }))
  await expect(titulo(page)).toBeFocused()
}

async function cadastrar(page: Page, nome: string): Promise<void> {
  await novaFolha(page)
  await titulo(page).fill(nome)
  await page.keyboard.press('Enter')
  await expect(folha(page)).toHaveCount(0)
  await expect(aviso(page)).toContainText('Documento cadastrado.')
}

/** Pelo teclado: abre o menu "…" do documento e escolhe a lixeira. */
async function excluir(page: Page, nome: string): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: `Mais ações de ${nome}` }))
  const opcao = page.getByRole('menuitem', { name: 'Enviar para a lixeira' })
  await expect(opcao).toBeFocused()
  await page.keyboard.press('Enter')
}

test('folha: o que foi digitado só se perde com confirmação', async ({ page }) => {
  test.setTimeout(60_000)
  await irParaDocumentos(page)

  // Sem nada digitado, Esc fecha direto.
  await novaFolha(page)
  await page.keyboard.press('Escape')
  await expect(folha(page)).toHaveCount(0)

  await novaFolha(page)
  await titulo(page).fill('Seguro')
  await conferir(page, 'folha')
  await page.keyboard.press('Escape')
  await expect(pergunta(page).getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await conferir(page, 'descartar')
  await page.keyboard.press('Escape')
  await expect(pergunta(page)).toHaveCount(0)
  await expect(titulo(page)).toHaveValue('Seguro')

  // Voltar no navegador: pergunta; recusar mantém a folha, aceitar fecha a folha e fica na tela.
  await page.evaluate(() => history.back())
  await responder(page, 'Cancelar')
  await expect(page).toHaveURL(/\/documentos$/)
  await expect(titulo(page)).toHaveValue('Seguro')
  await page.evaluate(() => history.back())
  await responder(page, 'Descartar')
  await expect(folha(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/documentos$/)

  // Com a folha fechada, voltar sai da tela.
  await page.evaluate(() => history.back())
  await expect(page).toHaveURL(/\/hoje$/)
})

test('folha no celular: arrastar para baixo fecha, e pergunta se há algo digitado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/documentos')
  const arrastar = async () => {
    const alca = (await page.getByTestId('folha-alca').boundingBox())!
    const x = alca.x + alca.width / 2
    await page.mouse.move(x, alca.y + 2)
    await page.mouse.down()
    for (let y = 40; y <= 480; y += 40) await page.mouse.move(x, alca.y + y)
    await page.mouse.up()
  }
  await novaFolha(page)
  // Encostada embaixo, com a largura toda.
  const caixa = (await folha(page).boundingBox())!
  expect(caixa.width).toBe(360)
  expect(Math.round(caixa.y + caixa.height)).toBe(740)
  await arrastar()
  await expect(folha(page)).toHaveCount(0)

  await novaFolha(page)
  await titulo(page).fill('Contrato')
  await arrastar()
  await responder(page, 'Cancelar')
  await expect(titulo(page)).toHaveValue('Contrato')
  // Volta ao lugar de onde saiu.
  await expect
    .poll(async () => {
      const depois = (await folha(page).boundingBox())!
      return Math.round(depois.y + depois.height)
    })
    .toBe(740)

  // Pouca altura, como com o teclado aberto: o último campo e o botão continuam ao alcance.
  await page.setViewportSize({ width: 360, height: 360 })
  await page.getByLabel('Observações').focus()
  await expect(page.getByLabel('Observações')).toBeInViewport({ ratio: 0.5 })
  await expect(page.getByRole('button', { name: 'Cadastrar documento' })).toBeInViewport({
    ratio: 1,
  })

  // Girar o aparelho não troca o modo da folha aberta: o texto continua lá.
  await page.setViewportSize({ width: 900, height: 740 })
  await expect(titulo(page)).toHaveValue('Contrato')
})

test('Desfazer: traz de volta pelo teclado, também em outra tela, e a falha é dita', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000)
  await irParaDocumentos(page)
  await cadastrar(page, 'CNH')

  await excluir(page, 'CNH')
  await expect(aviso(page)).toContainText('CNH foi para a lixeira.')
  await expect(page.getByRole('button', { name: 'Abrir documento CNH' })).toHaveCount(0)
  await conferir(page, 'aviso')
  // O foco estava no menu que sumiu: vai para Desfazer, e o aviso espera.
  await expect(aviso(page).getByRole('button', { name: 'Desfazer' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toContainText('CNH voltou da lixeira.')
  await expect(page.getByRole('button', { name: 'Abrir documento CNH' })).toBeVisible()

  // Trocar de tela não cancela.
  await excluir(page, 'CNH')
  await expect(aviso(page)).toContainText('CNH foi para a lixeira.')
  await page.evaluate(() => history.back())
  await expect(page).not.toHaveURL(/\/documentos$/)
  await aviso(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(aviso(page)).toContainText('CNH voltou da lixeira.')

  await page.evaluate(() => history.forward())
  await expect(page.getByRole('button', { name: 'Abrir documento CNH' })).toBeVisible()
  await context.setOffline(true)
  await excluir(page, 'CNH')
  await expect(aviso(page)).toContainText(/internet|conexão/i)
  await expect(aviso(page).getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Abrir documento CNH' })).toBeVisible()
  await context.setOffline(false)
})

test('Desfazer some depois de 8 segundos', async ({ page }) => {
  await page.goto('/documentos')
  await cadastrar(page, 'CNH')
  await page.getByRole('button', { name: 'Mais ações de CNH' }).click()
  await page.getByRole('menuitem', { name: 'Enviar para a lixeira' }).click()
  const desfazer = aviso(page).getByRole('button', { name: 'Desfazer' })
  await expect(desfazer).toBeVisible()
  await page.mouse.move(5, 5)
  await page.waitForTimeout(6_000)
  await expect(desfazer).toBeVisible()
  await expect(desfazer).toHaveCount(0, { timeout: 4_000 })
})

test('excluir sessão de Prática pede confirmação e Esc não exclui', async ({ page }) => {
  await page.goto('/pratica')
  await page.locator('#pratica-titulo').fill('Escalas')
  await acionarBotao(page.getByRole('button', { name: 'Criar item' }))
  await page.locator('#pratica-item').selectOption({ index: 1 })
  await page.locator('#pratica-minutos').fill('20')
  await acionarBotao(page.getByRole('button', { name: 'Registrar sessão' }))
  const excluirSessao = page.getByRole('button', { name: /^Excluir sessão de Escalas/ })
  await acionarBotao(excluirSessao)
  await expect(pergunta(page)).toContainText(/Escalas em .*20 min.*Não dá para desfazer/)
  await expect(pergunta(page).getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await conferir(page, 'excluir-sessao')
  await page.keyboard.press('Escape')
  await expect(pergunta(page)).toHaveCount(0)
  await expect(excluirSessao).toBeFocused()
  await acionarBotao(excluirSessao)
  await responder(page, 'Excluir sessão')
  await expect(excluirSessao).toHaveCount(0)
})
