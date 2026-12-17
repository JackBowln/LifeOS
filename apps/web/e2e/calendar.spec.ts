import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

test.describe('Calendário', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('calendario'))
  })

  test('mostra tarefas no dia do prazo e cria tarefa direto no dia', async ({ page }) => {
    const day = todayLisbon(3)
    await page.goto('/tarefas')
    await page.locator('#tarefa-titulo').fill('Consulta médica')
    await page.locator('#tarefa-prazo').fill(day)
    await page.getByRole('button', { name: 'Adicionar tarefa', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Tarefa criada/)

    await page.goto('/calendario')
    const cell = page.locator(`button[data-date="${day}"]`)
    await expect(cell).toContainText('1')
    await cell.click()
    await expect(cell).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: /Consulta médica/ })).toHaveCount(0)
    await expect(page.locator('aside').getByText('Consulta médica')).toBeVisible()

    await page.locator('#dia-titulo').fill('Exame de sangue')
    await page.getByRole('button', { name: 'Adicionar neste dia', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Tarefa criada em/)
    await expect(page.locator('aside').getByText('Exame de sangue')).toBeVisible()
    await expect(cell).toContainText('2')
  })

  test('acessibilidade (axe) no calendário', async ({ page }) => {
    await page.goto('/calendario')
    await expect(page.getByRole('heading', { level: 1, name: 'Calendário' })).toBeVisible()
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
  })
})
