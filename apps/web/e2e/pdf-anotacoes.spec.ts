import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  abrirColecao,
  abrirNovoItem,
  acionarBotao,
  criarColecao,
  enviarFolha,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

const leitorDe = (page: Page): Locator =>
  page.getByRole('region', { name: 'Leitor de dois-paginas.pdf' })

const PDF = readFileSync(join(process.cwd(), 'e2e/fixtures/dois-paginas.pdf'))

async function criarItemComPdf(page: Page, buffer = PDF): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('pdf-anotacoes'))
  await page.goto('/colecoes')
  await criarColecao(page, 'Documentos', [['Documento', 'file']])
  await abrirColecao(page, 'Documentos')
  await abrirNovoItem(page)
  await page.locator('#item-titulo').fill('Contrato')
  const campo = page.getByRole('group', { name: 'Documento' })
  await campo.getByLabel('Escolher arquivo para Documento').setInputFiles({
    name: 'dois-paginas.pdf',
    mimeType: 'application/pdf',
    buffer,
  })
  // O primeiro envio espera a função de cota ligar no emulador, que pode passar de 5 segundos.
  await expect(campo.getByRole('button', { name: 'Ler dois-paginas.pdf' })).toBeVisible({
    timeout: 15_000,
  })
}

/** Seleciona parte do texto da página, como a pessoa faria com o mouse ou o toque. */
async function selecionar(page: Page, texto: string): Promise<void> {
  await leitorDe(page)
    .getByTestId('pdf-texto')
    .locator('span')
    .first()
    .evaluate((span, wanted) => {
      const node = span.firstChild as Text
      const start = node.data.indexOf(wanted)
      document.getSelection()?.setBaseAndExtent(node, start, node, start + wanted.length)
    }, texto)
}

test('PDF: busca no arquivo inteiro e texto selecionável na posição certa (LIFE-30)', async ({
  page,
  isMobile,
}) => {
  await criarItemComPdf(page)
  await acionarBotao(page.getByRole('button', { name: 'Ler dois-paginas.pdf' }))
  const leitor = leitorDe(page)
  const texto = leitor.getByTestId('pdf-texto').getByText('Pagina um')
  await expect(texto).toBeVisible()

  // O texto fica sobre a palavra desenhada: 72 de 300 pontos à esquerda, letra de 36 pontos.
  const folha = (await leitor.locator('canvas').boundingBox())!
  const palavra = (await texto.boundingBox())!
  expect((palavra.x - folha.x) / folha.width).toBeCloseTo(72 / 300, 1)
  expect(palavra.height / folha.height).toBeCloseTo(36 / 300, 1)

  if (!isMobile) {
    await texto.scrollIntoViewIfNeeded()
    const area = (await texto.boundingBox())!
    await page.mouse.move(area.x + 1, area.y + area.height / 2)
    await page.mouse.down()
    await page.mouse.move(area.x + area.width - 1, area.y + area.height / 2, { steps: 5 })
    await page.mouse.up()
    expect(await page.evaluate(() => document.getSelection()?.toString().trim())).toBe('Pagina um')
    await expect(leitor.getByRole('blockquote')).toHaveText('Pagina um')
  }

  const busca = leitor.getByLabel('Buscar no PDF')
  await busca.fill('PÁGINA')
  await busca.press('Enter')
  await expect(leitor.getByText('Resultado 1 de 2, na página 1')).toBeVisible()
  await expect(leitor.locator('[data-destaque=current]')).toHaveCount(1)
  await leitor.screenshot({ path: test.info().outputPath('busca.png') })
  await busca.press('Enter')
  await expect(leitor.getByText('Resultado 2 de 2, na página 2')).toBeVisible()
  await expect(leitor.getByText('Página 2 de 2', { exact: true })).toBeVisible()
  await expect(leitor.locator('[data-destaque=current]')).toHaveCount(1)
  await busca.fill('recibo')
  await acionarBotao(leitor.getByRole('button', { name: 'Buscar', exact: true }))
  await expect(leitor.getByText('Nada encontrado para "recibo".')).toBeVisible()
  // Enter na busca não envia o formulário do item em volta.
  await expect(page.locator('#item-titulo')).toHaveValue('Contrato')
})

test('PDF: anotações continuam ao reabrir, com edição, exclusão e desfazer (LIFE-30)', async ({
  page,
}) => {
  await criarItemComPdf(page)
  await enviarFolha(page, 'Adicionar item')
  await expect(page.getByText('Item adicionado.')).toBeVisible()
  await acionarBotao(page.getByRole('button', { name: /^Editar Contrato/ }))
  await acionarBotao(page.getByRole('button', { name: 'Ler dois-paginas.pdf' }))
  const leitor = leitorDe(page)
  const lista = leitor.getByRole('list', { name: 'Minhas anotações' })
  const salvar = leitor.getByRole('button', { name: 'Salvar anotação' })
  await expect(leitor.getByTestId('pdf-texto').getByText('Pagina um')).toBeVisible()

  await acionarBotao(salvar)
  await expect(leitor.getByRole('alert')).toHaveText(/Selecione um trecho da página ou escreva/)

  await selecionar(page, 'um')
  await expect(leitor.getByRole('blockquote')).toHaveText('um')
  await leitor.getByLabel('Nova anotação na página 1').fill('Conferir a primeira')
  await acionarBotao(salvar)
  await expect(leitor.getByText('Anotação salva.')).toBeVisible()
  await expect(leitor.locator('[data-destaque=note]')).toHaveCount(1)

  await acionarBotao(leitor.getByRole('button', { name: 'Próxima página' }))
  await expect(leitor.locator('[data-destaque=note]')).toHaveCount(0)
  await leitor.getByLabel('Nova anotação na página 2').fill('Sobre a página inteira')
  await acionarBotao(salvar)
  await expect(lista.getByRole('listitem')).toHaveCount(2)

  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])

  await page.reload()
  await abrirColecao(page, 'Documentos')
  await acionarBotao(page.getByRole('button', { name: /^Editar Contrato/ }))
  await acionarBotao(page.getByRole('button', { name: 'Ler dois-paginas.pdf' }))
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  await expect(lista.getByText('Conferir a primeira')).toBeVisible()
  const destaque = leitor.locator('[data-destaque=note]')
  await expect(destaque).toHaveCount(1)
  // O destaque cobre só "um", o fim da linha, e não a linha toda.
  const linha = (await leitor.getByTestId('pdf-texto').getByText('Pagina um').boundingBox())!
  const marca = (await destaque.boundingBox())!
  expect(marca.width).toBeLessThan(linha.width / 2)
  expect(Math.abs(marca.x + marca.width - (linha.x + linha.width))).toBeLessThan(3)

  await acionarBotao(lista.getByRole('button', { name: 'Editar a anotação: um' }))
  await lista.getByLabel('Texto da anotação: um').fill('Texto novo')
  await acionarBotao(lista.getByRole('button', { name: 'Salvar alteração' }))
  await expect(lista.getByText('Texto novo')).toBeVisible()
  await acionarBotao(lista.getByRole('button', { name: 'Excluir a anotação: um' }))
  await expect(lista.getByRole('listitem')).toHaveCount(1)
  await expect(destaque).toHaveCount(0)
  await acionarBotao(leitor.getByRole('button', { name: 'Desfazer' }))
  await expect(destaque).toHaveCount(1)

  await acionarBotao(lista.getByRole('button', { name: /^Ir para a anotação: Sobre a página/ }))
  await expect(leitor.getByText('Página 2 de 2', { exact: true })).toBeVisible()
  await expect(leitor.locator('canvas')).toBeInViewport()
})

test('PDF: seleção feita antes de a página terminar de montar não se perde (LIFE-111)', async ({
  page,
}) => {
  await criarItemComPdf(page)
  // Aparelho lento: cada quadro demora, e o texto já aparece antes de o leitor ficar pronto.
  await page.evaluate(() => {
    const real = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => window.setTimeout(() => real(callback), 1000)
  })
  await acionarBotao(page.getByRole('button', { name: 'Ler dois-paginas.pdf' }))
  const leitor = leitorDe(page)
  await expect(leitor.getByTestId('pdf-texto').getByText('Pagina um')).toBeVisible()
  await selecionar(page, 'um')
  await expect(leitor.getByRole('blockquote')).toHaveText('um')
})

test('PDF: página girada mantém o texto e o destaque sobre a palavra (LIFE-30)', async ({
  page,
}) => {
  const girado = PDF.toString('latin1').replaceAll('/MediaBox', '/Rotate 90 /MediaBox')
  await criarItemComPdf(page, Buffer.from(girado, 'latin1'))
  await acionarBotao(page.getByRole('button', { name: 'Ler dois-paginas.pdf' }))
  const leitor = leitorDe(page)
  await leitor.getByLabel('Buscar no PDF').fill('pagina')
  await leitor.getByLabel('Buscar no PDF').press('Enter')
  const destaque = leitor.locator('[data-destaque=current]')
  await expect(destaque).toHaveCount(1)
  // Girado 90 graus, o texto desce a partir de 72 de 300 pontos do topo.
  const folha = (await leitor.locator('canvas').boundingBox())!
  const marca = (await destaque.boundingBox())!
  expect(marca.height).toBeGreaterThan(marca.width)
  expect((marca.y - folha.y) / folha.height).toBeCloseTo(72 / 300, 1)
  expect((marca.x + marca.width / 2 - folha.x) / folha.width).toBeCloseTo(0.54, 1)
  await page.screenshot({ path: test.info().outputPath('girado.png'), fullPage: true })
})
