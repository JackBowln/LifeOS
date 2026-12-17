import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

const ALL_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** Marca os sete dias, para o hábito valer hoje qualquer que seja o dia do teste. */
async function everyDay(page: Page): Promise<void> {
  for (const day of ALL_DAYS) await page.getByRole('checkbox', { name: day }).check()
}

test.describe('Fase 5: hábitos e check-ins', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('habitos'))
    await page.goto('/habitos')
  })

  test('hábito numérico: valor parcial não conta, meta atingida conta', async ({ page }) => {
    await page.locator('#habito-nome').fill('Ler')
    await page.locator('#habito-tipo').selectOption('numeric')
    await page.locator('#habito-unidade').fill('páginas')
    await page.locator('#habito-meta').fill('10')
    await everyDay(page)
    await page.getByRole('button', { name: 'Criar hábito' }).click()
    await expect(page.getByText('Hábito criado.')).toBeVisible()

    await page.getByLabel('Valor de hoje (páginas)').fill('4')
    await page.getByRole('button', { name: 'Registrar valor de hoje para Ler' }).click()
    await expect(page.getByText('4 de 10 páginas', { exact: false }).first()).toBeVisible()
    // Hoje parcial não quebra nem conta na sequência.
    await expect(page.getByText('Sequência: 0 dias').first()).toBeVisible()

    await page.getByLabel('Valor de hoje (páginas)').fill('10')
    await page.getByRole('button', { name: 'Registrar valor de hoje para Ler' }).click()
    await expect(page.getByText('Sequência: 1 dia').first()).toBeVisible()
    await expect(page.getByText(/Taxa: 100%/)).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /habitos').toEqual([])
  })

  test('hábito binário: marcar, desfazer, pausar e arquivar', async ({ page }) => {
    await page.locator('#habito-nome').fill('Meditar')
    await everyDay(page)
    await page.getByRole('button', { name: 'Criar hábito' }).click()
    await expect(page.getByText('Hábito criado.')).toBeVisible()

    await page.getByRole('button', { name: 'Marcar Meditar como feito hoje' }).click()
    await expect(page.getByText('Feito', { exact: true }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Desfazer registro de hoje de Meditar' }).click()
    await expect(page.getByRole('button', { name: 'Marcar Meditar como feito hoje' })).toBeVisible()

    // Pausa planejada: o dia aparece como pausado e a ação de retomar devolve "sem registro".
    await page.getByRole('button', { name: 'Pausar Meditar hoje' }).click()
    await expect(page.getByText('Pausado', { exact: true }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Retomar Meditar hoje' }).click()
    await expect(page.getByRole('button', { name: 'Pausar Meditar hoje' })).toBeVisible()

    await page.getByRole('button', { name: 'Arquivar hábito Meditar' }).click()
    await expect(page.getByText('Meditar foi arquivado.')).toBeVisible()
    await page.getByRole('button', { name: 'Arquivados' }).click()
    await expect(page.getByRole('button', { name: 'Reativar hábito Meditar' })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /habitos (arquivados)').toEqual([])
  })
})
