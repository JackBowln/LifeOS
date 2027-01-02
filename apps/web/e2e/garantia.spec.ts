import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import {
  abrirColecao,
  abrirNovoItem,
  acaoDe,
  acionarBotao,
  criarColecao,
  enviarFolha,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

const PDF = Buffer.from('%PDF-1.4\n%%EOF\n')

test('garantia: guarda o recibo, avisa antes de vencer e pode ser desligada (LIFE-72)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('garantia'))
  await page.goto('/colecoes')
  await criarColecao(page, 'Equipamentos', [['Marca']])
  await abrirColecao(page, 'Equipamentos')

  const folha = await abrirNovoItem(page)
  await folha.locator('#item-titulo').fill('Aspirador')
  await acionarBotao(folha.getByRole('button', { name: 'Adicionar garantia' }))
  await acionarBotao(folha.getByRole('button', { name: 'Adicionar item' }))
  await expect(folha.getByRole('alert')).toHaveText(
    'Informe quando a garantia vence ou remova a garantia.',
  )
  const vence = new Date(`${todayLisbon()}T12:00:00Z`)
  vence.setUTCDate(vence.getUTCDate() + 10)
  await folha.getByLabel('Garantia até').fill(vence.toISOString().slice(0, 10))
  await expect(folha.getByLabel('Avisar quantos dias antes')).toHaveValue('30')
  const recibo = folha.getByRole('group', { name: 'Recibo' })
  const arquivo = recibo.getByLabel('Escolher arquivo para Recibo')
  await arquivo.setInputFiles({
    name: 'nota.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('x'),
  })
  await expect(recibo.getByRole('alert')).toHaveText('Use uma foto (JPEG, PNG ou WebP) ou um PDF.')
  await arquivo.setInputFiles({ name: 'recibo.pdf', mimeType: 'application/pdf', buffer: PDF })
  await expect(recibo.getByRole('button', { name: 'Ver recibo.pdf', exact: true })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations, 'folha com garantia').toEqual([])
  if (process.env.CAPTURA) {
    await recibo.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${process.env.CAPTURA}/l72-${test.info().project.name}.png` })
  }
  await enviarFolha(page, 'Adicionar item')

  // A limpeza de arquivos conhece o recibo.
  await acionarBotao(page.getByRole('button', { name: 'Todas as coleções' }))
  await acaoDe(page, 'Coleções', 'Armazenamento de arquivos')
  await page.getByRole('button', { name: 'Limpar anexos sem item' }).click()
  await expect(page.getByText('Nenhum anexo sem item para remover.')).toBeVisible()

  await page.goto('/automacoes')
  const central = page.getByRole('region', { name: 'Central de avisos' })
  const alerta = central.getByRole('listitem').filter({ hasText: 'Aspirador' })
  await expect(alerta).toContainText('Vence em 10 dias')
  const regra = page.getByRole('checkbox', { name: /Garantias perto do vencimento/ })
  await regra.click()
  await expect(alerta).toHaveCount(0)
  await regra.click()
  await alerta.getByRole('link', { name: 'Abrir' }).click()

  // O aviso abre o item. Com prazo menor que o que falta, não avisa; vazio também não.
  const edicao = page.getByRole('dialog', { name: 'Editar item' })
  await expect(edicao.locator('#item-titulo')).toHaveValue('Aspirador')
  await expect(edicao.getByRole('button', { name: 'Ver recibo.pdf', exact: true })).toBeVisible()
  await edicao.getByLabel('Avisar quantos dias antes').fill('')
  await enviarFolha(page, 'Salvar item')
  await page.goto('/automacoes')
  await expect(regra).toBeChecked()
  await expect(central).toBeVisible()
  await expect(alerta).toHaveCount(0)

  await page.goto('/colecoes')
  await abrirColecao(page, 'Equipamentos')
  await acionarBotao(page.getByRole('button', { name: 'Editar Aspirador' }))
  await expect(edicao.getByLabel('Avisar quantos dias antes')).toHaveValue('')
  await acionarBotao(edicao.getByRole('button', { name: 'Remover garantia' }))
  await enviarFolha(page, 'Salvar item')
  await acionarBotao(page.getByRole('button', { name: 'Editar Aspirador' }))
  await expect(edicao.getByRole('button', { name: 'Adicionar garantia' })).toBeVisible()
  await expect(edicao.getByRole('button', { name: 'Ver recibo.pdf', exact: true })).toHaveCount(0)
})
