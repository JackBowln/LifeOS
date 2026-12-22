import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

const ALL_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** Marca os sete dias, para o hábito valer hoje qualquer que seja o dia do teste. */
async function everyDay(page: Page): Promise<void> {
  for (const day of ALL_DAYS) await page.getByRole('checkbox', { name: day }).check()
}

/** Ordem dos blocos do Hoje gravada na conta, lida direto dos emuladores. */
async function ordemNaConta(page: Page, email: string): Promise<string[]> {
  const headers = { authorization: 'Bearer owner' }
  const conta = await page.request.post(
    'http://localhost:9099/identitytoolkit.googleapis.com/v1/projects/demo-lifeos/accounts:lookup',
    { headers, data: { email: [email] } },
  )
  const uid = ((await conta.json()) as { users: { localId: string }[] }).users[0]!.localId
  const prefs = await page.request.get(
    `http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents/users/${uid}/preferences/current`,
    { headers },
  )
  if (!prefs.ok()) return []
  const { fields } = (await prefs.json()) as {
    fields: {
      todayLayout: {
        arrayValue: { values: { mapValue: { fields: { id: { stringValue: string } } } }[] }
      }
    }
  }
  return fields.todayLayout.arrayValue.values.map((item) => item.mapValue.fields.id.stringValue)
}

test.describe('Fase 5: hábitos e check-ins', () => {
  let email = ''
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('habitos')
    await signUpAndEnter(page, email)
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

  test('Hoje: check-in no bloco de hábitos, que pode ser movido e ocultado (LIFE-3)', async ({
    page,
  }) => {
    await page.locator('#habito-nome').fill('Meditar')
    await everyDay(page)
    await page.getByRole('button', { name: 'Criar hábito' }).click()
    await expect(page.getByText('Hábito criado.')).toBeVisible()
    await page.locator('#habito-nome').fill('Ler')
    await page.locator('#habito-tipo').selectOption('numeric')
    await page.locator('#habito-unidade').fill('páginas')
    await page.locator('#habito-meta').fill('10')
    await everyDay(page)
    await page.getByRole('button', { name: 'Criar hábito' }).click()
    await expect(page.getByLabel('Valor de hoje (páginas)')).toBeVisible()

    await page.goto('/hoje')
    const bloco = page.getByTestId('widget-habitos')
    await expect(bloco.getByText('0 de 2 feitos')).toBeVisible()
    await bloco.getByRole('button', { name: 'Marcar Meditar como feito hoje' }).click()
    await expect(bloco.getByText('1 de 2 feitos')).toBeVisible()
    await bloco.getByRole('button', { name: 'Registrar valor de hoje para Ler' }).click()
    await expect(bloco.getByRole('alert')).toHaveText('Informe um valor para Ler.')
    await bloco.getByLabel('Valor de hoje para Ler (páginas)').fill('4')
    await bloco.getByLabel('Valor de hoje para Ler (páginas)').press('Enter')
    await expect(bloco.getByText('4 de 10 páginas')).toBeVisible()
    await expect(bloco.getByText('1 de 2 feitos')).toBeVisible()
    await bloco.getByLabel('Valor de hoje para Ler (páginas)').fill('10')
    await bloco.getByRole('button', { name: 'Registrar valor de hoje para Ler' }).click()
    await expect(bloco.getByText('2 de 2 feitos')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /hoje com hábitos').toEqual([])

    await page.reload()
    await expect(bloco.getByText('2 de 2 feitos')).toBeVisible()
    await bloco.getByRole('button', { name: 'Desfazer registro de hoje de Meditar' }).click()
    await expect(bloco.getByText('1 de 2 feitos')).toBeVisible()

    // Do Hoje para Hábitos sem recarregar: o histórico completo entra no lugar do dia.
    await bloco.getByRole('link', { name: 'Abrir Hábitos' }).click()
    await expect(page).toHaveURL(/\/habitos$/)
    await expect(page.getByText('10 de 10 páginas').first()).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/hoje$/)

    // A disposição com o bloco novo é aceita pelas regras: volta da conta, sem a cópia local.
    await page.getByText('Personalizar o Hoje').click()
    await page.getByRole('button', { name: 'Subir Hábitos de hoje' }).click()
    const ordem = () =>
      page
        .locator('[data-testid^="widget-"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')))
    await expect.poll(async () => (await ordem()).indexOf('widget-habitos')).toBe(5)
    await expect.poll(async () => (await ordemNaConta(page, email)).indexOf('habitos')).toBe(5)
    await page.evaluate(() => localStorage.removeItem('lifeos.preferences.v1'))
    await page.reload()
    await expect.poll(async () => (await ordem()).indexOf('widget-habitos')).toBe(5)

    await page.getByText('Personalizar o Hoje').click()
    await page.getByRole('checkbox', { name: 'Hábitos de hoje' }).uncheck()
    await expect(bloco).toHaveCount(0)
  })
})
