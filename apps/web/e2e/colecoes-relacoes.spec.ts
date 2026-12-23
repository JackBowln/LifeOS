import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

async function semViolacoes(page: Page, onde: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(results.violations, onde).toEqual([])
}

test.describe('Estatísticas e relacionamentos de coleções (LIFE-29)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('relacoes'))
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Equipamentos')
    await page.locator('#campo-rotulo-0').fill('Preço')
    await page.locator('#campo-tipo-0').selectOption('number')
    await page.getByRole('button', { name: 'Adicionar campo' }).click()
    await page.locator('#campo-rotulo-1').fill('Estado')
    await page.locator('#campo-tipo-1').selectOption('enum')
    await page.locator('#campo-opcoes-1').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Equipamentos', exact: true }).click()
    for (const [title, price, state] of [
      ['Violão', '1200', 'usado'],
      ['Capotraste', '50,5', 'novo'],
      ['Afinador', '', 'novo'],
    ] as const) {
      await page.locator('#item-titulo').fill(title)
      await page.locator('#item-preco').fill(price)
      await page.locator('#item-estado').selectOption(state)
      await page.getByRole('button', { name: 'Adicionar item' }).click()
      await expect(page.locator('#item-titulo')).toHaveValue('')
    }
  })

  test('a visão Estatísticas resume os campos e segue os filtros', async ({ page }) => {
    await page.getByRole('button', { name: 'Estatísticas', exact: true }).click()
    const price = page.getByRole('region', { name: 'Preço' })
    await expect(price).toContainText('1250,5')
    await expect(price).toContainText('625,25')
    await expect(price).toContainText('Sem valor: 1.')
    const state = page.getByRole('region', { name: 'Estado' })
    await expect(state.getByRole('listitem').filter({ hasText: 'novo' })).toContainText('2 (67%)')
    await semViolacoes(page, 'violações nas estatísticas')
    await state.scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath('estatisticas.png') })

    await page.locator('#filtro-estado').selectOption('usado')
    await expect(state.getByRole('listitem')).toHaveCount(1)
    await expect(price).not.toContainText('1250,5')
  })

  test('a relação aparece nos dois itens, sobrevive à recarga e pode ser desfeita do outro lado', async ({
    page,
  }) => {
    const related = page.getByRole('list', { name: 'Relacionados a este item' })
    await page.getByRole('button', { name: 'Editar Violão' }).click()
    await page.locator('#item-preco').fill('1300')
    await page.locator('#relacionar-busca').fill('capo')
    await page.getByRole('button', { name: 'Relacionar com Capotraste' }).click()
    await expect(related.getByRole('link', { name: /Capotraste/ })).toBeVisible()
    // Relacionar não perde o que está no formulário, e salvar depois não perde a relação.
    await expect(page.locator('#item-preco')).toHaveValue('1300')
    await page.getByRole('button', { name: 'Salvar item' }).click()
    await expect(page.getByRole('cell', { name: '1300' })).toBeVisible()

    await page.reload()
    await page.getByRole('button', { name: 'Equipamentos', exact: true }).click()
    await page.getByRole('button', { name: 'Editar Capotraste' }).click()
    await expect(related.getByRole('link', { name: /Violão/ })).toBeVisible()
    await semViolacoes(page, 'violações nos relacionados')
    await related.scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath('relacionados.png') })

    await page.getByRole('button', { name: 'Desfazer relação com Violão' }).click()
    await expect(page.getByText('Relação com Violão desfeita.')).toBeVisible()
    await expect(related).toHaveCount(0)
    await page.getByRole('button', { name: 'Editar Violão' }).click()
    await expect(page.getByText('Nenhum ainda.')).toBeVisible()
  })
})
