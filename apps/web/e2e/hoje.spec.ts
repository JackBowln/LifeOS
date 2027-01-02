import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  acionarBotao,
  aviso,
  organizarHoje,
  responder,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
  usarTema,
  criarTarefa,
} from './fixtures'

/** Organização nos cartões e faixa de destaques do Hoje (ADR-134, LIFE-99). */
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('hoje'))
  await expect(page.getByTestId('widget-hoje')).toBeVisible()
})

const editar = (page: Page) => page.getByRole('button', { name: 'Editar o Hoje' })
const barra = (page: Page) => page.getByRole('group', { name: 'Organizar o Hoje' })
const botao = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cartao = (page: Page, id: string) => page.locator(`[data-bloco="${id}"]`)
const faixa = (page: Page) => page.getByRole('list', { name: 'Tarefas atrasadas e para hoje' })
const galeria = (page: Page) => page.getByRole('dialog', { name: 'Adicionar cartões' })

/** Ordem na tela: durante o arraste ela vem do CSS, e não do DOM. */
const ordem = (page: Page) =>
  page.locator('[data-bloco]').evaluateAll((els) =>
    els
      .map((el) => ({ id: (el as HTMLElement).dataset.bloco!, order: +getComputedStyle(el).order }))
      .sort((a, b) => a.order - b.order)
      .map((item) => item.id),
  )

async function conferir(page: Page, nome: string): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await usarTema(page, colorScheme)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações em ${nome}, tema ${colorScheme}`).toEqual([])
    if (process.env.CAPTURA)
      await page.screenshot({
        path: `${process.env.CAPTURA}/l99-${nome}-${colorScheme}-${test.info().project.name}.png`,
        fullPage: true,
      })
  }
}

async function centro(alvo: Locator): Promise<{ x: number; y: number }> {
  const box = (await alvo.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('organiza só com o teclado: Cancelar volta, Concluído salva na conta', async ({ page }) => {
  await editar(page).focus()
  await page.keyboard.press('Enter')
  await expect(barra(page)).toBeFocused()
  await conferir(page, 'organizar')

  // Mover, alargar e esconder, com o foco sempre em um botão útil.
  await botao(page, 'Mover Para hoje para antes').focus()
  await page.keyboard.press('Enter')
  await expect(botao(page, 'Mover Para hoje para antes')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(botao(page, 'Mover Para hoje para depois')).toBeFocused()
  expect((await ordem(page)).slice(0, 3)).toEqual(['hoje', 'urgentes', 'atrasadas'])
  await botao(page, 'Alargar Para hoje').focus()
  await page.keyboard.press('Enter')
  await expect(botao(page, 'Estreitar Para hoje')).toBeFocused()
  await botao(page, 'Esconder Preferências ativas').focus()
  await page.keyboard.press('Enter')
  await expect(cartao(page, 'preferencias')).toHaveCount(0)
  await expect(botao(page, 'Esconder Quem está de folga')).toBeFocused()

  await botao(page, 'Cancelar').click()
  await expect(editar(page)).toBeFocused()
  await expect(cartao(page, 'preferencias')).toBeVisible()
  expect((await ordem(page)).slice(0, 2)).toEqual(['urgentes', 'atrasadas'])

  await organizarHoje(page, async () => {
    await botao(page, 'Mover Para hoje para antes').click()
    await botao(page, 'Alargar Para hoje').click()
    await botao(page, 'Esconder Preferências ativas').click()
  })
  const conferirSalvo = async () => {
    await expect(cartao(page, 'hoje')).toHaveClass(/col-span-2/)
    await expect(cartao(page, 'preferencias')).toHaveCount(0)
    expect((await ordem(page)).slice(0, 3)).toEqual(['urgentes', 'hoje', 'atrasadas'])
  }
  await conferirSalvo()
  // Volta da conta, sem a cópia deste aparelho.
  await expect
    .poll(async () => {
      await page.evaluate(() => localStorage.removeItem('lifeos.preferences.v1'))
      await page.reload()
      await expect(cartao(page, 'hoje')).toBeVisible()
      return cartao(page, 'preferencias').count()
    })
    .toBe(0)
  await conferirSalvo()

  await organizarHoje(page, () => botao(page, 'Restaurar padrão').click())
  await expect(cartao(page, 'preferencias')).toBeVisible()
  await expect(cartao(page, 'hoje')).not.toHaveClass(/col-span-2/)
})

test('mudança que não chegou à conta continua depois de recarregar, e então é enviada (LIFE-89)', async ({
  page,
}) => {
  await expect(cartao(page, 'preferencias')).toBeVisible()
  await page.route('**/Write/channel**', (route) => route.abort())
  await organizarHoje(page, () => botao(page, 'Esconder Preferências ativas').click())
  await expect(cartao(page, 'preferencias')).toHaveCount(0)
  const pendente = () =>
    page.evaluate(() => localStorage.getItem('lifeos.preferences.pendente.v1') !== null)
  expect(await pendente()).toBe(true)

  // Recarrega com o envio ainda bloqueado: a conta continua com a versão antiga.
  await page.reload()
  await page.unroute('**/Write/channel**')
  await expect(cartao(page, 'hoje')).toBeVisible()
  // Espera a conta responder e receber a mudança: só então não há mais nada a enviar.
  await expect.poll(pendente, { timeout: 15_000 }).toBe(false)
  await expect(cartao(page, 'preferencias')).toHaveCount(0)

  // Agora vem da conta, sem nada guardado neste aparelho.
  await page.evaluate(() => localStorage.removeItem('lifeos.preferences.v1'))
  await page.reload()
  await expect(cartao(page, 'hoje')).toBeVisible()
  await expect(cartao(page, 'preferencias')).toHaveCount(0)
})

test('adicionar cartões lista só os escondidos; sem nenhum cartão, explica', async ({ page }) => {
  await editar(page).click()
  await botao(page, 'Adicionar cartões').click()
  // O do GitHub depende de uma conta: é o único que começa escondido (LIFE-46).
  await expect(galeria(page).getByRole('listitem')).toHaveText([/GitHub.*Issues e PRs/])
  await botao(page, 'Adicionar GitHub').click()
  await expect(galeria(page)).toContainText('Todos os cartões já estão no Hoje.')
  await botao(page, 'Fechar').click()

  await botao(page, 'Esconder Música').click()
  await botao(page, 'Esconder Despesas do mês').click()
  await botao(page, 'Adicionar cartões').click()
  await expect(galeria(page).getByRole('listitem')).toHaveText([
    /Música.*Spotify/,
    /Despesas do mês.*total gasto/,
  ])
  await conferir(page, 'galeria')
  await botao(page, 'Adicionar Música').click()
  await expect(galeria(page).getByRole('listitem')).toHaveCount(1)
  await expect(botao(page, 'Adicionar Despesas do mês')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(botao(page, 'Fechar')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(cartao(page, 'musica')).toBeVisible()

  while (await page.locator('[data-bloco]').count())
    await page
      .getByRole('button', { name: /^Esconder / })
      .first()
      .click()
  await expect(botao(page, 'Adicionar cartões')).toBeFocused()
  await botao(page, 'Concluído').click()
  await expect(page.getByText('Todos os cartões do Hoje estão escondidos.')).toBeVisible()
  await conferir(page, 'vazio')
  await botao(page, 'Adicionar cartões').click()
  await expect(galeria(page).getByRole('listitem')).toHaveCount(11)
})

test('sair no meio da organização pergunta antes de descartar', async ({ page }) => {
  const sair = () => page.getByRole('link', { name: 'Tarefas', exact: true }).first().click()
  await editar(page).click()
  // Os cartões ficam inertes: tocar no conteúdo não abre a tela deles.
  await cartao(page, 'caixa').getByTestId('widget-caixa').click({ force: true })
  await expect(page).toHaveURL(/\/hoje$/)

  await botao(page, 'Esconder Música').click()
  await sair()
  await responder(page, 'Cancelar')
  await expect(barra(page)).toBeVisible()
  await expect(cartao(page, 'musica')).toHaveCount(0)
  await sair()
  await responder(page, 'Descartar')
  await expect(page).toHaveURL(/\/tarefas$/)
  await page.goBack()
  await expect(cartao(page, 'musica')).toBeVisible()
})

test('arrasta o cartão pela alça, com mouse e com toque', async ({ page, browserName }, info) => {
  await expect(page.getByTestId('widget-caixa')).toBeVisible()
  await editar(page).click()
  const alca = (id: string) => cartao(page, id).locator('[data-alca]')

  // No meio da tela: junto às bordas o arraste rola a página.
  await cartao(page, 'atrasadas').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  let de = await centro(alca('atrasadas'))
  let para = await centro(cartao(page, 'hoje'))
  await page.mouse.move(de.x, de.y)
  await page.mouse.down()
  await page.mouse.move(para.x, para.y, { steps: 8 })
  // O resultado aparece antes de soltar, e o cartão acompanha o ponteiro.
  await expect.poll(async () => (await ordem(page)).slice(1, 3)).toEqual(['hoje', 'atrasadas'])
  await expect
    .poll(async () => {
      const segurando = await centro(alca('atrasadas'))
      return Math.abs(segurando.x - para.x) + Math.abs(segurando.y - para.y)
    })
    .toBeLessThan(4)
  if (process.env.CAPTURA)
    await page.screenshot({ path: `${process.env.CAPTURA}/l99-arraste-${info.project.name}.png` })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect.poll(async () => (await ordem(page)).slice(1, 3)).toEqual(['atrasadas', 'hoje'])

  await page.mouse.move(de.x, de.y)
  await page.mouse.down()
  await page.mouse.move(para.x, para.y, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await ordem(page)).slice(1, 3)).toEqual(['hoje', 'atrasadas'])

  if (browserName === 'chromium' && info.project.use.hasTouch) {
    const toque = await page.context().newCDPSession(page)
    const enviar = (type: string, ponto?: { x: number; y: number }) =>
      toque.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: ponto ? [ponto] : [],
      })
    de = await centro(alca('caixa'))
    para = await centro(cartao(page, 'hoje'))
    await enviar('touchStart', de)
    for (let passo = 1; passo <= 8; passo++)
      await enviar('touchMove', {
        x: de.x + ((para.x - de.x) * passo) / 8,
        y: de.y + ((para.y - de.y) * passo) / 8,
      })
    await expect.poll(async () => (await ordem(page))[1]).toBe('caixa')
    await enviar('touchEnd')
  } else {
    await botao(page, 'Mover Caixa de entrada para antes').click()
    await botao(page, 'Mover Caixa de entrada para antes').click()
  }
  await expect.poll(async () => (await ordem(page)).slice(1, 3)).toEqual(['caixa', 'hoje'])
  await botao(page, 'Concluído').click()
  await page.reload()
  await expect(cartao(page, 'caixa')).toBeVisible()
  expect((await ordem(page)).slice(0, 4)).toEqual(['urgentes', 'caixa', 'hoje', 'atrasadas'])
})

test('faixa: até 5 tarefas, desliza, conclui e desfaz', async ({ page }, info) => {
  test.setTimeout(90_000)
  await expect(page.getByText('Nada atrasado nem para hoje.')).toBeVisible()
  await criarTarefa(page, 'Pagar o aluguel', { prazo: todayLisbon(-3), repete: 'month' })
  await criarTarefa(page, 'Levar o carro na revisão e pedir o orçamento dos pneus', {
    prazo: todayLisbon(-2),
  })
  for (const titulo of ['Comprar pão', 'Ligar para a avó', 'Regar as plantas', 'Tirar o lixo'])
    await criarTarefa(page, titulo, { prazo: todayLisbon() })
  await criarTarefa(page, 'Só amanhã', { prazo: todayLisbon(1) })

  await page.goto('/hoje')
  const itens = faixa(page).getByRole('listitem')
  await expect(itens).toHaveCount(5)
  await expect(itens.first()).toContainText('Pagar o aluguel')
  await expect(itens.first()).toContainText('Atrasada')
  await expect(faixa(page)).not.toContainText('Só amanhã')
  await conferir(page, 'faixa')

  const rolagem = () => faixa(page).evaluate((el) => el.scrollLeft)
  const fim = () =>
    faixa(page).evaluate((el) => el.scrollLeft + el.clientWidth >= el.scrollWidth - 1)
  if (info.project.name.startsWith('mobile')) {
    await expect(botao(page, 'Próximo')).toBeHidden()
    const { x, y } = await centro(itens.first())
    const toque = await page.context().newCDPSession(page)
    const enviar = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) =>
      toque.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as [] })
    await enviar('touchStart', [{ x, y }])
    for (let passo = 1; passo <= 10; passo++) await enviar('touchMove', [{ x: x - passo * 22, y }])
    await enviar('touchEnd', [])
    await expect.poll(rolagem).toBeGreaterThan(100)
  } else {
    await expect(botao(page, 'Anterior')).toHaveAttribute('aria-disabled', 'true')
    for (let vez = 0; vez < 2; vez++) {
      const antes = await rolagem()
      await botao(page, 'Próximo').press('Enter')
      await expect.poll(rolagem).toBeGreaterThan(antes)
    }
    await expect.poll(fim).toBe(true)
    await expect(botao(page, 'Próximo')).toHaveAttribute('aria-disabled', 'true')
    await expect(botao(page, 'Próximo')).toBeFocused()
    await botao(page, 'Anterior').click()
    await expect(botao(page, 'Próximo')).toHaveAttribute('aria-disabled', 'false')
  }

  // Concluir retira da faixa e chama a sexta; Desfazer devolve ao mesmo lugar.
  await acionarBotao(botao(page, 'Concluir Comprar pão'))
  await expect(faixa(page)).not.toContainText('Comprar pão')
  await expect(itens).toHaveCount(5)
  await expect(aviso(page)).toContainText('"Comprar pão" concluída.')
  await acionarBotao(aviso(page).getByRole('button', { name: 'Desfazer' }))
  await expect(faixa(page)).toContainText('Comprar pão')
  await expect(aviso(page)).toContainText('Tarefa reaberta.')

  // Repetida: concluir leva o prazo para o mês seguinte, e Desfazer traz o prazo de volta.
  await acionarBotao(botao(page, 'Concluir Pagar o aluguel'))
  await expect(aviso(page)).toContainText('Próxima ocorrência em')
  await expect(faixa(page)).not.toContainText('Pagar o aluguel')
  await acionarBotao(aviso(page).getByRole('button', { name: 'Desfazer' }))
  await expect(itens.first()).toContainText('Pagar o aluguel')
  await expect(itens.first()).toContainText(todayLisbon(-3).split('-').reverse().join('/'))

  // O cartão de número abre a tela dele em qualquer ponto.
  await page.getByTestId('widget-hoje').click({ force: true })
  await expect(page).toHaveURL(/\/tarefas$/)
})
