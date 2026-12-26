import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  abrirColecao,
  abrirNovoItem,
  criarColecao,
  enviarFolha,
  fecharFolha,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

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
    await criarColecao(page, 'Equipamentos', [
      ['Preço', 'number'],
      ['Estado', 'enum', 'novo, usado'],
    ])
    await abrirColecao(page, 'Equipamentos')
    for (const [title, price, state] of [
      ['Violão', '1200', 'usado'],
      ['Capotraste', '50,5', 'novo'],
      ['Afinador', '', 'novo'],
    ] as const) {
      await abrirNovoItem(page)
      await page.locator('#item-titulo').fill(title)
      await page.locator('#item-preco').fill(price)
      await page.locator('#item-estado').selectOption(state)
      await enviarFolha(page, 'Adicionar item')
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

    await page.getByText('Filtros e ordem').click()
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
    await enviarFolha(page, 'Salvar item')
    await expect(page.getByRole('cell', { name: '1300' })).toBeVisible()

    await page.reload()
    await abrirColecao(page, 'Equipamentos')
    await page.getByRole('button', { name: 'Editar Capotraste' }).click()
    await expect(related.getByRole('link', { name: /Violão/ })).toBeVisible()
    await semViolacoes(page, 'violações nos relacionados')
    await related.scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath('relacionados.png') })

    await page.getByRole('button', { name: 'Desfazer relação com Violão' }).click()
    await expect(page.getByText('Relação com Violão desfeita.')).toBeVisible()
    await expect(related).toHaveCount(0)
    await fecharFolha(page, 'Cancelar')
    await page.getByRole('button', { name: 'Editar Violão' }).click()
    await expect(page.getByText('Nenhum ainda.')).toBeVisible()
  })
})
