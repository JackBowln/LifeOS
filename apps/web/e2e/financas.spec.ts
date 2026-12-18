import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Fase 6: finanças pessoais', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('financas'))
    await page.goto('/financas')
  })

  test('receita e despesa entram no saldo; lixeira tira do resumo e restaura', async ({ page }) => {
    const summary = page.getByRole('region', { name: 'Resumo do mês' })
    const saldo = summary.locator('dl > div').filter({ hasText: 'Saldo' })

    await page.locator('#financas-tipo').selectOption('receita')
    await page.locator('#financas-valor').fill('1500,00')
    await page.locator('#financas-categoria').fill('Salário')
    await page.locator('#financas-descricao').fill('Freela')
    await page.getByRole('button', { name: 'Registrar lançamento' }).click()
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toBeVisible()

    await page.locator('#financas-tipo').selectOption('despesa')
    await page.locator('#financas-valor').fill('250,50')
    await page.locator('#financas-categoria').fill('Moradia')
    await page.locator('#financas-descricao').fill('Aluguel')
    await page.getByRole('button', { name: 'Registrar lançamento' }).click()
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toBeVisible()

    await expect(saldo.locator('dd', { hasText: /1\.249,50/ })).toBeVisible()
    await expect(summary.locator('dd', { hasText: /250,50/ })).toBeVisible()

    await page.getByRole('button', { name: 'Mover para lixeira: Aluguel' }).click()
    await expect(page.getByText('Aluguel movido para a lixeira.')).toBeVisible()
    await expect(saldo.locator('dd', { hasText: /1\.500,00/ })).toBeVisible()

    await page.locator('#financas-visao').selectOption('deleted')
    await page.getByRole('button', { name: 'Restaurar: Aluguel' }).click()
    await expect(page.getByText('Aluguel restaurado.')).toBeVisible()
    await expect(saldo.locator('dd', { hasText: /1\.249,50/ })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
  })

  test('valor inválido não grava', async ({ page }) => {
    await page.locator('#financas-valor').fill('1,234')
    await page.getByRole('button', { name: 'Registrar lançamento' }).click()
    await expect(page.getByText('Informe o valor, por exemplo 25,90.')).toBeVisible()
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toHaveCount(0)
  })
})
