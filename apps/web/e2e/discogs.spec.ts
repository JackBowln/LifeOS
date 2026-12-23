import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockFunction, signUpAndEnter, uniqueEmail } from './fixtures'

const RELEASE = {
  id: 249504,
  title: 'Disco de Teste',
  artist: 'Banda de Teste',
  year: 1987,
  label: 'Selo A',
  catalogNumber: 'PB 41447',
  country: 'UK',
  formats: ['Vinyl', 'LP'],
  genres: ['Rock'],
  styles: [],
}

test.describe('Discogs como fonte de metadados (LIFE-28)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('discogs'))
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Discos')
    await page.locator('#campo-rotulo-0').fill('Artista')
    await page.getByRole('button', { name: 'Adicionar campo' }).click()
    await page.locator('#campo-rotulo-1').fill('Código de barras')
    await page.locator('#campo-tipo-1').selectOption('barcode')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Discos', exact: true }).click()
  })

  test('sem conta conectada, o servidor recusa e a tela diz o que fazer', async ({ page }) => {
    await page.locator('#item-codigo_de_barras').fill('9780306406157')
    await page.getByRole('button', { name: 'Buscar no Discogs' }).click()
    await expect(
      page.getByText('Conecte o Discogs em Configurações para buscar discos.'),
    ).toBeVisible()
  })

  test('a escolha preenche o formulário, nada é gravado antes e a atribuição fica no item', async ({
    page,
  }) => {
    // O Discogs exige uma conta real: aqui a resposta da função é de exemplo.
    await mockFunction(page, 'discogsSearch', async () => ({
      releases: [RELEASE, { ...RELEASE, id: 7, title: 'Outra prensagem', year: null }],
    }))
    const search = page.getByRole('button', { name: 'Buscar no Discogs' })
    await expect(search).toBeDisabled()
    await page.locator('#item-codigo_de_barras').fill('9780306406157')
    await search.click()

    const found = page.getByRole('region', { name: 'Discos encontrados' })
    await expect(found.getByRole('listitem')).toHaveCount(2)
    await expect(
      found.getByRole('link', { name: /Data provided by Discogs/ }).first(),
    ).toHaveAttribute('href', 'https://www.discogs.com/release/249504')
    await expect(page.getByText(/not affiliated with, sponsored or endorsed by/)).toBeVisible()
    await expect(page.locator('#item-titulo')).toHaveValue('')
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações na busca de discos').toEqual([])
    await found.scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath('discogs.png') })

    await found.getByRole('button', { name: /^Usar Disco de Teste/ }).click()
    await expect(page.locator('#item-titulo')).toHaveValue('Disco de Teste')
    await expect(page.locator('#item-artista')).toHaveValue('Banda de Teste')
    const row = page.getByRole('row', { name: /Disco de Teste/ })
    await expect(row).toHaveCount(0)

    await page.getByRole('button', { name: 'Adicionar item' }).click()
    const credit = row.getByRole('link', { name: /Data provided by Discogs/ })
    await expect(credit).toHaveAttribute('href', 'https://www.discogs.com/release/249504')

    // Editar mantém a origem; trocar o código por outro a retira.
    await page.reload()
    await page.getByRole('button', { name: 'Discos', exact: true }).click()
    await expect(credit).toBeVisible()
    await page.getByRole('button', { name: 'Editar Disco de Teste' }).click()
    await page.locator('#item-artista').fill('Outro nome')
    await page.getByRole('button', { name: 'Salvar item' }).click()
    await expect(row.getByRole('cell', { name: 'Outro nome' })).toBeVisible()
    await expect(credit).toBeVisible()
    await page.getByRole('button', { name: 'Editar Disco de Teste' }).click()
    await page.locator('#item-codigo_de_barras').fill('4006381333931')
    await page.getByRole('button', { name: 'Salvar item' }).click()
    await expect(row.getByRole('cell', { name: '4006381333931' })).toBeVisible()
    await expect(credit).toHaveCount(0)
  })
})
