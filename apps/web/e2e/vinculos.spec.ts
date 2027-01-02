import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  abrirColecao,
  abrirFormulario,
  abrirNovoItem,
  abrirTarefa,
  acaoDaTarefa,
  acionarBotao,
  convidar,
  criarColecao,
  criarEspaco,
  criarProjeto,
  criarTarefa,
  enviarFolha,
  fecharFolha,
  novaNota,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

const secao = (page: Page) =>
  page.locator('details').filter({ has: page.locator('summary', { hasText: /^\s*Vínculos/ }) })
const abrirSecao = (page: Page) => secao(page).locator('summary').click()
const vinculados = (page: Page, titulo: string) =>
  page.getByRole('list', { name: `Vinculados a ${titulo}` })

async function vincular(page: Page, titulo: string): Promise<void> {
  await secao(page).getByLabel('Vincular a', { exact: true }).fill(titulo)
  await acionarBotao(page.getByRole('button', { name: `Vincular a ${titulo}`, exact: true }))
  await expect(page.getByText(`Vinculado a ${titulo}.`)).toBeVisible()
}

async function criarViagem(page: Page, nome: string): Promise<void> {
  await page.goto('/viagens')
  const folha = await abrirFormulario(page, 'Nova viagem')
  await folha.getByLabel('Nome da viagem').fill(nome)
  await folha.getByLabel('Ida').fill(todayLisbon(10))
  await enviarFolha(page, 'Criar viagem')
}

async function semViolacoes(page: Page, onde: string): Promise<void> {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(resultado.violations, onde).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('vinculos'))
})

test('Vínculos: abre nos dois sentidos, some com a outra ponta na lixeira e volta ao restaurar (LIFE-41)', async ({
  page,
}) => {
  await criarViagem(page, 'Porto')
  await page.goto('/tarefas')
  await criarTarefa(page, 'Comprar passagem')
  await abrirTarefa(page, 'Comprar passagem')
  await abrirSecao(page)
  await expect(page.getByText('Nenhum ainda.')).toBeVisible()
  await vincular(page, 'Porto')
  await expect(secao(page).locator('summary')).toHaveText(/Vínculos \(1\)/)
  await semViolacoes(page, 'folha da tarefa')
  if (process.env.CAPTURA)
    await page.screenshot({ path: `${process.env.CAPTURA}/tarefa-${test.info().project.name}.png` })

  // Da tarefa para a viagem, e de volta.
  await vinculados(page, 'Comprar passagem').getByRole('link', { name: 'Porto' }).click()
  await expect(page).toHaveURL(/\/viagens$/)
  await expect(page.getByRole('heading', { name: 'Porto', exact: true })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Roteiro de Porto', exact: true })).toHaveText(
    'Fechar roteiro',
  )
  await abrirSecao(page)
  await expect(vinculados(page, 'Porto')).toContainText('Comprar passagem')
  await semViolacoes(page, 'roteiro da viagem')
  if (process.env.CAPTURA)
    await page.screenshot({ path: `${process.env.CAPTURA}/viagem-${test.info().project.name}.png` })
  await vinculados(page, 'Porto').getByRole('link', { name: 'Comprar passagem' }).click()
  await expect(page).toHaveURL(/\/tarefas$/)
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue('Comprar passagem')
  await page.keyboard.press('Escape')

  // Na lixeira, a outra ponta deixa de abrir e a tela diz por quê.
  await acaoDaTarefa(page, 'Comprar passagem', 'Enviar para a lixeira')
  await expect(page.getByText(/para a lixeira/).first()).toBeVisible()
  await page.goto('/viagens')
  await acionarBotao(page.getByRole('button', { name: 'Roteiro de Porto', exact: true }))
  await abrirSecao(page)
  await expect(page.getByText('1 registro vinculado está na lixeira.')).toBeVisible()
  await expect(vinculados(page, 'Porto')).toHaveCount(0)
  await page.goto('/tarefas')
  await acionarBotao(page.getByRole('tab', { name: /^Lixeira \(1\)/ }))
  await acionarBotao(page.getByRole('button', { name: 'Restaurar', exact: true }))
  await expect(page.getByRole('tab', { name: 'Lixeira (0)' })).toBeVisible()
  await page.goto('/viagens')
  await acionarBotao(page.getByRole('button', { name: 'Roteiro de Porto', exact: true }))
  await abrirSecao(page)
  await expect(vinculados(page, 'Porto')).toContainText('Comprar passagem')
})

test('Vínculos: projeto e mapa se ligam, e desfazer vale para os dois (LIFE-41)', async ({
  page,
}) => {
  await page.goto('/projetos')
  await criarProjeto(page, 'Reforma')
  await page.goto('/mapas-mentais')
  const folha = await abrirFormulario(page, 'Novo mapa')
  await folha.getByLabel('Nome do novo mapa').fill('Ideias da casa')
  await enviarFolha(page, 'Criar mapa')
  await abrirSecao(page)
  await vincular(page, 'Reforma')

  await vinculados(page, 'Ideias da casa').getByRole('link', { name: 'Reforma' }).click()
  await expect(page).toHaveURL(/\/projetos$/)
  await expect(page.getByRole('heading', { name: 'Reforma', exact: true })).toBeFocused()
  await abrirSecao(page)
  await acionarBotao(page.getByRole('button', { name: 'Desfazer vínculo com Ideias da casa' }))
  await expect(page.getByText('Vínculo com Ideias da casa desfeito.')).toBeVisible()
  await expect(secao(page).locator('summary')).toHaveText(/Vínculos \(0\)/)
  await page.reload()
  await expect(secao(page).locator('summary')).toHaveText(/Vínculos \(0\)/)
})

test('Vínculos: nota e item se ligam, e quem só lê abre sem poder mudar (LIFE-41)', async ({
  page,
  browser,
}) => {
  test.slow()
  await criarEspaco(page, 'Família')
  await page.goto('/colecoes')
  await criarColecao(page, 'Equipamentos', [['Marca']])
  await abrirColecao(page, 'Equipamentos')
  await abrirNovoItem(page)
  await page.locator('#item-titulo').fill('Furadeira')
  await enviarFolha(page, 'Adicionar item')
  await novaNota(page)
  await page.locator('#nota-titulo').fill('Garantia da furadeira')
  await page.getByRole('button', { name: 'Salvar agora' }).click()
  await expect(page).toHaveURL(/nota=(?!nova)/)
  await abrirSecao(page)
  await vincular(page, 'Furadeira')

  const leitor = await (await browser.newContext()).newPage()
  const notaAberta = page.url()
  await convidar(page, leitor, 'viewer')
  await leitor.goto(notaAberta)
  await abrirSecao(leitor)
  const link = vinculados(leitor, 'Garantia da furadeira').getByRole('link', { name: 'Furadeira' })
  await expect(link).toBeVisible({ timeout: 15_000 })
  await expect(leitor.getByRole('button', { name: /Desfazer vínculo/ })).toHaveCount(0)
  await expect(leitor.getByLabel('Vincular a', { exact: true })).toHaveCount(0)
  await link.click()
  await expect(leitor.getByRole('dialog', { name: 'Furadeira' })).toBeVisible()
  await abrirSecao(leitor)
  await vinculados(leitor, 'Furadeira').getByRole('link', { name: 'Garantia da furadeira' }).click()
  await expect(leitor.locator('#nota-titulo')).toHaveValue('Garantia da furadeira')
})

test('Vínculos: documento pessoal abre nos dois sentidos, e os outros membros não o veem (LIFE-110)', async ({
  page,
  browser,
}) => {
  test.slow()
  await criarEspaco(page, 'Família')
  await criarViagem(page, 'Porto')
  await page.goto('/tarefas')
  await criarTarefa(page, 'Renovar passaporte')
  await page.goto('/documentos')
  const folha = await abrirFormulario(page, 'Novo documento')
  await folha.getByLabel('Título').fill('Passaporte')
  await enviarFolha(page, 'Cadastrar documento')
  await acionarBotao(page.getByRole('button', { name: 'Abrir documento Passaporte' }))
  await abrirSecao(page)
  await vincular(page, 'Porto')
  await semViolacoes(page, 'folha do documento')
  if (process.env.CAPTURA)
    await page.screenshot({ path: `${process.env.CAPTURA}/l110-${test.info().project.name}.png` })

  // Do documento para a viagem, e de volta.
  await vinculados(page, 'Passaporte').getByRole('link', { name: 'Porto' }).click()
  await expect(page).toHaveURL(/\/viagens$/)
  await abrirSecao(page)
  await expect(vinculados(page, 'Porto')).toContainText('Passaporte (Documento, só você vê)')
  await vinculados(page, 'Porto').getByRole('link', { name: 'Passaporte' }).click()
  await expect(page).toHaveURL(/\/documentos$/)
  await expect(page.getByRole('dialog', { name: 'Editar documento' })).toBeVisible()
  await fecharFolha(page, 'Cancelar')

  // Pela tarefa também dá para vincular.
  await page.goto('/tarefas')
  await abrirTarefa(page, 'Renovar passaporte')
  await abrirSecao(page)
  await vincular(page, 'Passaporte')
  await page.keyboard.press('Escape')

  const editora = await (await browser.newContext()).newPage()
  await convidar(page, editora, 'editor')
  await editora.goto('/viagens')
  await acionarBotao(editora.getByRole('button', { name: 'Roteiro de Porto', exact: true }))
  await expect(secao(editora).locator('summary')).toHaveText(/Vínculos \(0\)/)
  await abrirSecao(editora)
  await expect(editora.getByText('Nenhum ainda.')).toBeVisible()
  await secao(editora).getByLabel('Vincular a', { exact: true }).fill('Passaporte')
  await expect(editora.getByRole('button', { name: 'Vincular a Renovar passaporte' })).toBeVisible()
  await expect(editora.getByRole('button', { name: 'Vincular a Passaporte' })).toHaveCount(0)

  await page.goto('/documentos')
  await acionarBotao(page.getByRole('button', { name: 'Abrir documento Passaporte' }))
  await expect(secao(page).locator('summary')).toHaveText(/Vínculos \(2\)/)
  await abrirSecao(page)
  await acionarBotao(page.getByRole('button', { name: 'Desfazer vínculo com Porto' }))
  await expect(secao(page).locator('summary')).toHaveText(/Vínculos \(1\)/)
  await fecharFolha(page, 'Cancelar')

  // Em outro espaço, o vínculo não some sem explicação.
  await criarEspaco(page, 'Trabalho')
  await page.goto('/documentos')
  await acionarBotao(page.getByRole('button', { name: 'Abrir documento Passaporte' }))
  await abrirSecao(page)
  await expect(page.getByText('Há 1 vínculo em outro espaço.')).toBeVisible()
})
