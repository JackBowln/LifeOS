import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  abrirColecao,
  abrirFoto,
  abrirNovoItem,
  acaoDaColecao,
  acionarBotao,
  criarColecao,
  enviarFolha,
  fecharFolha,
  responder,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
} from './fixtures'

const FOTO = readFileSync(join(import.meta.dirname, 'fixtures/foto-200x100.png'))

/** Nos dois temas: sem violações e sem rolagem lateral da página. */
async function conferir(page: Page, onde: string): Promise<void> {
  for (const tema of ['light', 'dark'] as const) {
    await usarTema(page, tema)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `${onde} (${tema})`).toEqual([])
  }
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(sobra, `${onde}: rolagem lateral`).toBeLessThanOrEqual(0)
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('colecoes'))
})

test('Coleções abre pela lista, e tocar em uma foto recente abre o item (LIFE-102)', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await criarColecao(page, 'Livros', [['Autor']])
  // Nada de formulário na página: cada um fica em uma folha.
  await expect(page.locator('main input, main form')).toHaveCount(0)
  await abrirFoto(page)
  await page
    .locator('#foto-arquivo')
    .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: FOTO })
  await page.locator('#foto-titulo').fill('Duna')
  await page.locator('#foto-destino').selectOption({ label: 'Livros' })
  await conferir(page, 'cadastro por foto')
  await enviarFolha(page, 'Salvar cadastro')

  // Fotos bastantes para a faixa passar da largura do celular.
  for (const titulo of ['Dom Casmurro', 'Vidas secas', 'Torto arado']) {
    await abrirFoto(page)
    await page
      .locator('#foto-arquivo')
      .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: FOTO })
    await page.locator('#foto-titulo').fill(titulo)
    await page.locator('#foto-destino').selectOption({ label: 'Livros' })
    await enviarFolha(page, 'Salvar cadastro')
  }

  const cartao = page.getByRole('listitem').filter({ hasText: 'Livros' })
  await expect(cartao).toContainText('4 itens')
  await expect(cartao.locator('img')).toHaveCount(3)
  await conferir(page, 'lista de coleções')

  await abrirColecao(page, 'Livros')
  await expect(page).toHaveURL(/\?colecao=/)
  await conferir(page, 'coleção aberta')
  await page
    .getByRole('list', { name: 'Fotos recentes' })
    .getByRole('button', { name: 'Abrir Duna' })
    .press('Enter')
  await expect(page.getByRole('dialog', { name: 'Editar item' })).toBeVisible()
  await expect(page.locator('#item-titulo')).toHaveValue('Duna')
  await conferir(page, 'folha do item')
  await fecharFolha(page, 'Cancelar')

  await page.goBack()
  await expect(page).toHaveURL(/\/colecoes$/)
  await expect(page.getByRole('link', { name: 'Livros', exact: true })).toBeFocused()
})

test('voltar com o item pela metade pergunta antes e fica na coleção (LIFE-102)', async ({
  page,
}) => {
  await criarColecao(page, 'Discos', [['Artista']])
  await abrirColecao(page, 'Discos')
  const folha = await abrirNovoItem(page)
  await folha.locator('#item-titulo').fill('Kind of Blue')
  await page.goBack()
  await responder(page, 'Cancelar')
  await expect(folha.locator('#item-titulo')).toHaveValue('Kind of Blue')
  await page.goBack()
  await responder(page, 'Descartar')
  await expect(folha).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Discos: itens (0)' })).toBeVisible()
  await expect(page).toHaveURL(/\?colecao=/)
})

test('acrescentar campo e recarregar com a coleção no endereço (LIFE-102)', async ({ page }) => {
  await criarColecao(page, 'Plantas')
  await abrirColecao(page, 'Plantas')
  await acaoDaColecao(page, 'Plantas', 'Acrescentar campo')
  await page.locator('#campo-rotulo-0').fill('Regar a cada')
  await conferir(page, 'acrescentar campo')
  await enviarFolha(page, 'Acrescentar campo')
  await expect(page.getByText(/Campo adicionado/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Plantas: itens (0)' })).toBeVisible()
  const folha = await abrirNovoItem(page)
  await expect(folha.getByLabel('Regar a cada')).toBeVisible()
  await fecharFolha(page, 'Cancelar')

  await page.goto('/colecoes?colecao=nao-existe')
  await expect(page.getByText('Essa coleção não está mais neste espaço.')).toBeVisible()
  await acionarBotao(page.getByRole('button', { name: 'Todas as coleções' }))
  await expect(page.getByRole('link', { name: 'Plantas', exact: true })).toBeVisible()
})
