import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { acionarBotao, signUpAndEnter, uniqueEmail } from './fixtures'

/** Valor de datetime-local (AAAA-MM-DDTHH:MM, horário local) para `daysFromNow` dias. */
function localDateTime(daysFromNow: number): string {
  const date = new Date(Date.now() + daysFromNow * 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

test.describe('Fase 5: entrevistas de candidaturas', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('entrevistas'))
    await page.goto('/carreira')
    await page.locator('#carreira-empresa').fill('Gama')
    await page.locator('#carreira-vaga').fill('Analista')
    await page.locator('#carreira-etapa').selectOption('aplicada')
    await acionarBotao(page.getByRole('button', { name: 'Criar candidatura' }))
    await expect(page.getByText('Candidatura criada.')).toBeVisible()
  })

  test('agenda entrevista futura; entrevista passada pede o desfecho', async ({ page }) => {
    const panel = page.getByRole('region', { name: 'Entrevistas' })

    await panel.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
    await panel.locator('#entrevista-quando').fill(localDateTime(3))
    await panel.locator('#entrevista-local').fill('Sala 2')
    await acionarBotao(panel.getByRole('button', { name: 'Agendar entrevista' }))
    await expect(page.getByText('Entrevista agendada.', { exact: true })).toBeVisible()
    await expect(panel.locator('li', { hasText: 'Gama — Analista' }).first()).toBeVisible()
    await expect(panel.getByText('Sala 2')).toBeVisible()

    await panel.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
    await panel.locator('#entrevista-quando').fill(localDateTime(-2))
    await acionarBotao(panel.getByRole('button', { name: 'Agendar entrevista' }))
    await expect(page.getByText('Entrevista agendada.', { exact: true })).toBeVisible()

    const pending = panel.getByRole('heading', { name: 'Aguardando o registro do desfecho' })
    await expect(pending).toBeVisible()
    await acionarBotao(panel.getByRole('button', { name: 'Marcar realizada' }))
    await expect(page.getByText(/marcada como realizada/)).toBeVisible()
    await expect(pending).toHaveCount(0)

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
  })

  test('sem data válida, o agendamento não grava', async ({ page }) => {
    const panel = page.getByRole('region', { name: 'Entrevistas' })
    await panel.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
    await acionarBotao(panel.getByRole('button', { name: 'Agendar entrevista' }))
    await expect(page.getByText('Informe a data e a hora da entrevista.')).toBeVisible()
    await expect(page.getByText('Entrevista agendada.', { exact: true })).toHaveCount(0)
  })
})
