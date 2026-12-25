import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, todayLisbon, uniqueEmail, criarTarefa } from './fixtures'

test.describe('Calendário', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('calendario'))
  })

  test('mostra tarefas no dia do prazo e cria tarefa direto no dia', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // Um dia do mês à vista.
    const day = todayLisbon()
    await criarTarefa(page, 'Consulta médica', { prazo: day })

    await page.goto('/calendario')
    const cell = page.locator(`button[data-date="${day}"]`)
    await expect(cell).toContainText('1')
    await cell.click()
    await expect(cell).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: /Consulta médica/ })).toHaveCount(0)
    await expect(page.locator('aside').getByText('Consulta médica')).toBeVisible()

    // No celular, o toque no dia leva até as tarefas dele.
    await expect(page.locator('aside').getByText('Consulta médica')).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Nova tarefa neste dia' }).click()
    const folha = page.getByRole('dialog', { name: 'Nova tarefa' })
    await expect(page.locator('#dia-titulo')).toBeFocused()
    await folha.getByRole('button', { name: 'Adicionar neste dia' }).click()
    await expect(folha.getByRole('alert')).toBeVisible()
    await page.locator('#dia-titulo').fill('Exame de sangue')
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
        .violations,
    ).toEqual([])
    await page.keyboard.press('Enter')
    await expect(folha).toHaveCount(0)
    await expect(page.getByRole('status')).toHaveText(/Tarefa criada em/)
    await expect(page.locator('aside').getByText('Exame de sangue')).toBeVisible()
    await expect(cell).toContainText('2')

    // O título abre os detalhes em Tarefas, com o prazo do dia.
    await page.locator('aside').getByRole('link', { name: 'Exame de sangue' }).click()
    const detalhes = page.getByRole('dialog', { name: 'Detalhes da tarefa' })
    await expect(detalhes.getByLabel('Título', { exact: true })).toHaveValue('Exame de sangue')
    await expect(detalhes.getByLabel('Prazo', { exact: true })).toHaveValue(day)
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
