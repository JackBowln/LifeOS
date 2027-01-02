import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'
import {
  acionarBotao,
  aviso,
  enviarFolha,
  registrarLancamento,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

/** Como os bancos exportam: linhas antes dos títulos, ponto e vírgula e codificação do Windows. */
const EXTRATO = [
  'Conta à ordem;;;',
  'Data Mov.;Descrição;Montante;Saldo',
  '05/01/2030;COMPRA PADARIA;-12,50;987,50',
  '05/01/2030;Café;-1,20;986,30',
  '05/01/2030;Café;-1,20;985,10',
  '06/01/2030;Ordenado;1.500,00;2.485,10',
  '07/01/2030;Sem certeza;1.234;0,00',
  '31/02/2030;Data errada;-5,00;0,00',
].join('\r\n')

const NS = 'http://schemas.openxmlformats.org'
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const texto = (ref: string, valor: string) =>
  `<c r="${ref}" t="inlineStr"><is><t>${valor}</t></is></c>`
/** Planilha com o valor em célula de número, como o Excel grava uma conta. */
const PLANILHA = zipSync({
  '[Content_Types].xml': strToU8(
    `${HEAD}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
  ),
  '_rels/.rels': strToU8(
    `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  ),
  'xl/workbook.xml': strToU8(
    `${HEAD}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="Gastos" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  ),
  'xl/_rels/workbook.xml.rels': strToU8(
    `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
  ),
  'xl/worksheets/sheet1.xml': strToU8(
    `${HEAD}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetData><row r="1">${texto('A1', 'Quando')}${texto('B1', 'Quanto')}${texto('C1', 'O quê')}</row><row r="2">${texto('A2', '10/01/2030')}<c r="B2"><v>59.970000000000006</v></c>${texto('C2', 'Livros')}</row></sheetData></worksheet>`,
  ),
})

test('importa extrato: colunas, erros por linha, repetidos e confirmação (LIFE-71)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('extrato'))
  await page.goto('/financas')
  await registrarLancamento(page, {
    valor: '12,50',
    categoria: 'Mercado',
    descricao: 'Pão',
    data: '2030-01-05',
  })
  const lancamentos = page.getByRole('region', { name: 'Lançamentos do mês' }).getByRole('listitem')
  await expect(lancamentos).toHaveCount(1)

  const abrir = page.getByRole('button', { name: 'Importar extrato' })
  const folha = page.getByRole('dialog', { name: 'Importar extrato' })
  const arquivo = folha.getByLabel('Arquivo (CSV ou XLSX)')
  await acionarBotao(abrir)
  await arquivo.setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(EXTRATO, 'latin1'),
  })

  await expect(folha.getByLabel('Descrição')).toHaveValue('1')
  await expect(folha.getByLabel('Valor', { exact: true })).toHaveValue('2')
  await expect(folha.getByLabel('Valor sem sinal de menos é')).toHaveValue('receita')
  await expect(folha.getByRole('status')).toContainText(
    '4 lançamentos para importar, 2 linhas com erro. Nada foi salvo ainda.',
  )
  const erros = folha.getByRole('list', { name: 'Linhas com erro' }).getByRole('listitem')
  await expect(erros).toContainText([
    /Linha 7.*Valor ambíguo: escreva 1234,00/,
    /Linha 8.*Data não reconhecida/,
  ])

  const lidos = folha.getByRole('list', { name: 'Lançamentos lidos' })
  const repetido = lidos.getByRole('checkbox', { name: /COMPRA PADARIA/ })
  await expect(repetido).not.toBeChecked()
  await expect(lidos).toContainText('Mesmo valor e data de "Pão", já registrado.')
  await expect(lidos).toContainText('Igual à linha 4.')
  const { violations } = await new AxeBuilder({ page }).include('[role=dialog]').analyze()
  expect(violations).toEqual([])
  if (process.env.CAPTURA)
    await page.screenshot({
      path: `${process.env.CAPTURA}/l71-${test.info().project.name}.png`,
    })

  // Dois cafés iguais no mesmo dia são de verdade: a pessoa decide.
  await lidos.getByRole('checkbox', { name: /Linha 5/ }).check()
  await folha.getByLabel('Categoria quando faltar').fill('Extrato')
  await enviarFolha(page, 'Importar 3 lançamentos')
  await expect(aviso(page)).toContainText('3 lançamentos importados.')
  await expect(lancamentos).toHaveCount(4)
  await expect(lancamentos.filter({ hasText: 'Ordenado' })).toContainText(/Extrato · Receita/)
  await expect(
    page.getByRole('region', { name: 'Resumo do mês' }).locator('dd').nth(2),
  ).toContainText('1.485,10')

  // De novo, o mesmo arquivo já chega todo marcado como repetido.
  await acionarBotao(abrir)
  await arquivo.setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(EXTRATO, 'latin1'),
  })
  await expect(folha.getByRole('button', { name: 'Importar 0 lançamentos' })).toBeDisabled()

  // Planilha sem títulos conhecidos: as colunas são escolhidas à mão.
  await arquivo.setInputFiles({
    name: 'gastos.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(PLANILHA),
  })
  await expect(folha.getByRole('status')).toContainText('Escolha as colunas')
  await folha.getByLabel('Data', { exact: true }).selectOption({ label: 'Quando' })
  await folha.getByLabel('Valor', { exact: true }).selectOption({ label: 'Quanto' })
  await folha.getByLabel('Descrição').selectOption({ label: 'O quê' })
  await expect(folha.getByLabel('Valor sem sinal de menos é')).toHaveValue('despesa')
  await enviarFolha(page, 'Importar 1 lançamento')
  await expect(lancamentos.filter({ hasText: 'Livros' })).toContainText('59,97')
  await page.reload()
  await page.locator('#financas-mes').fill('2030-01')
  await expect(lancamentos).toHaveCount(5)
})
