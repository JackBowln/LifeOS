import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  acionarBotao,
  enviarFolha,
  responder,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
  verNotas,
} from './fixtures'

/** Favoritas na navegação e botão + (ADR-133, LIFE-98). */
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('favoritas'))
})

const barra = (page: Page) => page.getByRole('navigation', { name: 'Navegação principal' })
const lateral = (page: Page) => page.getByRole('navigation', { name: 'Módulos' })
const editor = (page: Page) => page.getByRole('dialog', { name: 'Editar favoritas' })
const escolhidas = (page: Page) => editor(page).getByRole('list', { name: 'Favoritas' })
const mais = (page: Page) => barra(page).getByRole('button', { name: 'Mais' })
const CELULAR = { width: 360, height: 740 }
const COMPUTADOR = { width: 1280, height: 800 }

async function conferir(page: Page, nome: string, semRegra: string[] = []): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await usarTema(page, colorScheme)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .disableRules(semRegra)
      .analyze()
    expect(violations, `violações em ${nome}, tema ${colorScheme}`).toEqual([])
    if (process.env.CAPTURA)
      await page.screenshot({ path: `${process.env.CAPTURA}/l98-${nome}-${colorScheme}.png` })
  }
}

test('no celular: três favoritas, + no centro e Mais, com rótulos inteiros', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize(CELULAR)
  await page.goto('/hoje')
  await expect(barra(page).getByRole('link')).toHaveText(['Hoje', 'Tarefas', 'Notas'])
  const criar = (await barra(page).getByRole('button', { name: 'Criar' }).boundingBox())!
  expect(Math.round(criar.x + criar.width / 2)).toBe(180)
  expect(Math.min(criar.width, criar.height)).toBeGreaterThanOrEqual(44)
  await conferir(page, 'barra')

  // Mais fica marcado quando a tela atual não está na barra, e começa pelas outras favoritas.
  await expect(mais(page)).not.toHaveAttribute('aria-current')
  await mais(page).click()
  const menu = page.getByRole('dialog', { name: 'Todos os módulos' })
  await expect(menu.getByRole('heading', { level: 2 }).nth(1)).toHaveText('Favoritas')
  await expect(menu.locator('section').first().getByRole('link')).toHaveText([
    'Calendário',
    'Música',
  ])
  await conferir(page, 'mais')
  await menu.getByRole('link', { name: 'Calendário' }).click()
  await expect(page).toHaveURL(/\/calendario$/)
  await expect(mais(page)).toHaveAttribute('aria-current', 'page')

  // Nenhum nome de módulo é cortado na barra.
  const ids =
    'today inbox projects tasks calendar collections studies career habits focus practice schedule notes documents travel finance casa mindmaps music automations spaces settings'.split(
      ' ',
    )
  for (let i = 0; i < ids.length; i += 3) {
    await page.evaluate(
      (value) => localStorage.setItem('lifeos.favorites.v1', value),
      JSON.stringify(ids.slice(i, i + 3)),
    )
    await page.reload()
    await expect(barra(page).getByRole('link')).toHaveCount(Math.min(3, ids.length - i))
    const cortados = await barra(page)
      .locator('.truncate')
      .evaluateAll((els) =>
        els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent),
      )
    expect(cortados).toEqual([])
  }
})

test('editor pelo teclado em Mais: ordena, tira, põe e continua depois de recarregar', async ({
  page,
}) => {
  await page.setViewportSize(CELULAR)
  await page.goto('/hoje')
  await acionarBotao(mais(page))
  await acionarBotao(page.getByRole('button', { name: 'Editar favoritas' }))
  await expect(escolhidas(page).getByRole('listitem')).toHaveCount(5)
  await conferir(page, 'editor-celular')

  // O foco acompanha a linha: dá para continuar sem procurar o botão.
  await editor(page).getByRole('button', { name: 'Subir Música' }).focus()
  for (let i = 0; i < 4; i++) {
    await expect(page.getByRole('button', { name: 'Subir Música' })).toBeFocused()
    await page.keyboard.press('Enter')
  }
  await expect(editor(page).getByText('Música: posição 1 de 5.')).toBeAttached()
  await expect(page.getByRole('button', { name: 'Descer Música' })).toBeFocused()

  await editor(page).getByRole('checkbox', { name: 'Hoje' }).focus()
  await page.keyboard.press('Space')
  await expect(editor(page).getByRole('checkbox', { name: 'Hoje' })).toBeFocused()
  await expect(escolhidas(page).getByRole('checkbox')).toHaveCount(4)
  await editor(page).getByRole('checkbox', { name: 'Casa' }).focus()
  await page.keyboard.press('Space')
  await expect(editor(page).getByRole('checkbox', { name: 'Casa' })).toBeChecked()

  // Em breve não pode ser favorita; ao chegar a oito, as outras ficam bloqueadas.
  await expect(editor(page).getByRole('checkbox', { name: /Locais|Assistente/ })).toHaveCount(0)
  for (const nome of ['Projetos', 'Finanças', 'Viagens'])
    await editor(page).getByRole('checkbox', { name: nome }).check()
  await expect(editor(page).getByRole('checkbox', { name: 'Hoje' })).toBeDisabled()
  await expect(editor(page).getByText('Limite de 8 favoritas.')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(editor(page)).toHaveCount(0)
  await expect(mais(page)).toBeFocused()
  await expect(barra(page).getByRole('link')).toHaveText(['Música', 'Tarefas', 'Notas'])
  await page.reload()
  await expect(barra(page).getByRole('link')).toHaveText(['Música', 'Tarefas', 'Notas'])

  // Valor estragado volta ao padrão; lista vazia é uma escolha.
  await page.evaluate(() => localStorage.setItem('lifeos.favorites.v1', '{"quebrado"'))
  await page.reload()
  await expect(barra(page).getByRole('link')).toHaveText(['Hoje', 'Tarefas', 'Notas'])
  await page.evaluate(() => localStorage.setItem('lifeos.favorites.v1', '[]'))
  await page.reload()
  await expect(barra(page).getByRole('link')).toHaveText(['Hoje'])
  await expect(barra(page).getByRole('button')).toHaveCount(2)
})

test('no computador: favoritas no topo do menu, sem repetir, editadas em Configurações', async ({
  page,
}) => {
  await page.setViewportSize(COMPUTADOR)
  await page.goto('/configuracoes?grupo=navegacao')
  const favoritas = lateral(page).getByRole('list', { name: 'Favoritas' })
  await expect(favoritas.getByRole('link')).toHaveText([
    'Hoje',
    'Tarefas',
    'Notas e diário',
    'Calendário',
    'Música',
  ])
  for (const nome of ['Hoje', 'Música'])
    await expect(lateral(page).getByRole('link', { name: nome, exact: true })).toHaveCount(1)

  await acionarBotao(page.getByRole('button', { name: 'Editar favoritas' }))
  await conferir(page, 'editor-computador')
  await editor(page).getByRole('button', { name: 'Descer Hoje' }).click()
  await editor(page).getByRole('checkbox', { name: 'Calendário' }).uncheck()
  await editor(page).getByRole('button', { name: 'Concluir' }).click()
  await expect(page.getByRole('button', { name: 'Editar favoritas' })).toBeFocused()
  await expect(favoritas.getByRole('link')).toHaveText([
    'Tarefas',
    'Hoje',
    'Notas e diário',
    'Música',
  ])
  await expect(
    lateral(page)
      .getByRole('list', { name: 'Principal' })
      .getByRole('link', { name: 'Calendário' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Recolher menu lateral' }).click()
  await expect(favoritas.getByRole('link', { name: 'Notas e diário' })).toBeVisible()
  await conferir(page, 'lateral-recolhida')
})

const OPCOES: [string, RegExp, string][] = [
  ['Tarefa', /\/tarefas$/, '#tarefa-titulo'],
  ['Nota', /\/notas\?nota=nova$/, '#nota-titulo'],
  ['Captura', /\/caixa-de-entrada$/, '#captura-texto'],
  ['Lançamento', /\/financas$/, '#financas-valor'],
  ['Música', /\/musica$/, '#musica-titulo'],
  ['Cadastrar por foto', /\/colecoes$/, '#foto-arquivo'],
  // Sem pessoas na Casa, a compra começa por cadastrar uma.
  ['Compra', /\/casa\?aba=pessoas$/, '#casa-nova-pessoa'],
]

for (const tamanho of [CELULAR, COMPUTADOR])
  test(`+ leva cada opção ao campo de criação (${tamanho.width} px)`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize(tamanho)
    await page.goto('/hoje')
    const criar = async (opcao: string) => {
      await page.getByRole('button', { name: 'Criar', exact: true }).click()
      await page
        .getByRole(tamanho === CELULAR ? 'button' : 'menuitem', { name: opcao, exact: true })
        .click()
    }
    await page.getByRole('button', { name: 'Criar', exact: true }).click()
    await expect(page.getByRole(tamanho === CELULAR ? 'dialog' : 'menu')).toBeVisible()
    // O menu do Reka prende o foco e esconde o fundo; o axe só reconhece isso em diálogos.
    await conferir(page, `criar-${tamanho.width}`, tamanho === CELULAR ? [] : ['aria-hidden-focus'])
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Criar', exact: true })).toBeFocused()

    for (const [opcao, endereco, campo] of OPCOES) {
      await criar(opcao)
      await expect(page.locator(campo), opcao).toBeFocused({ timeout: 15_000 })
      await expect(page).toHaveURL(endereco)
      await expect(page.locator(campo), opcao).toBeInViewport({ ratio: 1 })
      // A folha cobre a tela: fecha antes de seguir.
      if (['Tarefa', 'Lançamento', 'Música', 'Cadastrar por foto'].includes(opcao))
        await page.keyboard.press('Escape')
      // Com a página rolada e o menu aberto, a barra do topo continua no lugar.
      if (tamanho === COMPUTADOR) {
        await page.getByRole('button', { name: 'Criar', exact: true }).click()
        await expect(page.getByRole('menu')).toBeInViewport({ ratio: 1 })
        await page.keyboard.press('Escape')
      }
    }

    // Já na tela, com outra aba aberta, e com uma edição em curso.
    await page.locator('#casa-nova-pessoa').fill('Ana')
    await page.getByRole('button', { name: 'Adicionar pessoa' }).click()
    await expect(
      page.getByRole('button', { name: 'Editar Ana' }).or(page.getByText('Ana').first()),
    ).toBeVisible()
    await criar('Compra')
    await expect(page.locator('#casa-compra-descricao')).toBeFocused()

    await criar('Nota')
    await verNotas(page)
    await page.getByRole('tab', { name: 'Diário privado' }).click()
    await criar('Nota')
    await expect(page.locator('#nota-titulo')).toBeFocused()

    await criar('Lançamento')
    await page.locator('#financas-valor').fill('12,00')
    await page.locator('#financas-categoria').fill('Mercado')
    await page.getByLabel('Descrição').fill('Feira')
    await enviarFolha(page, 'Registrar lançamento')
    // Com a folha aberta, a barra do app fica atrás dela: fechar pergunta, e o + abre em branco.
    await acionarBotao(page.getByRole('button', { name: 'Editar: Feira' }))
    await page.locator('#financas-valor').fill('13,00')
    await page.keyboard.press('Escape')
    await responder(page, 'Descartar')
    await criar('Lançamento')
    await expect(page.getByRole('dialog', { name: 'Novo lançamento' })).toBeVisible()
    await expect(page.locator('#financas-valor')).toBeFocused()
    await expect(page.locator('#financas-valor')).toHaveValue('')
  })
