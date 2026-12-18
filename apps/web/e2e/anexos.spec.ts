import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

// PNG 1x1 válido, de verdade.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

test.describe('Imagem e arquivo em coleções (ADR-063)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('anexos'))
  })

  async function createCollectionWithImage(page: Page): Promise<void> {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Fotos da casa')
    await page.locator('#campo-rotulo-0').fill('Capa')
    await page.locator('#campo-tipo-0').selectOption('image')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Fotos da casa', exact: true }).click()
    await page.locator('#item-titulo').fill('Abbey Road')
  }

  test('imagem válida é enviada, fica no item e aparece na lista', async ({ page }) => {
    await createCollectionWithImage(page)
    const capa = page.getByRole('group', { name: 'Capa' })
    await capa
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: PNG_1X1 })
    // O botão "Ver" só existe depois que o Storage confirmou o envio.
    await expect(capa.getByRole('button', { name: 'Ver capa.png', exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.getByText('Item adicionado.')).toBeVisible()
    const row = page.getByRole('row', { name: /Abbey Road/ })
    await expect(row.getByRole('cell', { name: 'capa.png' })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /colecoes').toEqual([])
  })

  test('arquivo com nome de imagem e conteúdo de programa é recusado antes do envio', async ({
    page,
  }) => {
    await createCollectionWithImage(page)
    await page
      .getByRole('group', { name: 'Capa' })
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({
        name: 'virus.png',
        mimeType: 'image/png',
        buffer: Buffer.from('MZ\x90\x00 isto é um programa, não uma imagem'),
      })
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Este arquivo não é uma imagem JPEG, PNG ou WebP.' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ver virus.png' })).toHaveCount(0)
  })
})
