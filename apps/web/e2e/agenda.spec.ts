import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

async function createTask(
  page: Page,
  title: string,
  options: { due?: string; estimate?: number } = {},
) {
  await page.goto('/tarefas')
  await page.locator('#tarefa-titulo').fill(title)
  if (options.due) await page.locator('#tarefa-prazo').fill(options.due)
  if (options.estimate) await page.locator('#tarefa-estimativa').fill(String(options.estimate))
  await page.getByRole('button', { name: 'Adicionar tarefa', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(/Tarefa criada/)
}

test.describe('Fase 3: avisos, planejamento e ICS', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('agenda'))
  })

  test('avisos mostram tarefa atrasada; desativar a regra tira o aviso e fica salvo', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await createTask(page, 'Revisar contrato', { due: todayLisbon(-2) })

    await page.goto('/automacoes')
    const centre = page.getByRole('region', { name: /Tarefas atrasadas/ })
    await expect(centre.getByText('Revisar contrato', { exact: false })).toBeVisible()

    await page.getByRole('checkbox', { name: 'Ativar Tarefas atrasadas' }).uncheck()
    await expect(page.getByText('Nenhum aviso agora.')).toBeVisible()

    await page.reload()
    await expect(page.getByRole('checkbox', { name: 'Ativar Tarefas atrasadas' })).not.toBeChecked()
    await expect(page.getByText('Nenhum aviso agora.')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /automacoes').toEqual([])
  })

  test('planejador sugere bloco na janela; arquivo ICS importado desconta o horário ocupado', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await createTask(page, 'Relatório mensal', { estimate: 60 })

    await page.goto('/calendario')
    const blocos = page.getByRole('list', { name: 'Blocos sugeridos' })
    await expect(blocos.getByText('Relatório mensal', { exact: true })).toBeVisible()
    await expect(blocos.getByText('09:00–10:00')).toBeVisible()

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Baixar blocos aceitos (.ics)' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe(`blocos-${todayLisbon()}.ics`)

    const day = todayLisbon().replace(/-/g, '')
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:reuniao-1',
      'SUMMARY:Reunião de equipe',
      `DTSTART;TZID=Europe/Lisbon:${day}T090000`,
      `DTEND;TZID=Europe/Lisbon:${day}T103000`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    await page
      .locator('#ics-arquivo')
      .setInputFiles({ name: 'agenda.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) })
    await expect(page.getByText('Reunião de equipe', { exact: true })).toBeVisible()
    await expect(page.getByText('Pré-visualização: nada foi gravado.')).toBeVisible()
    await expect(page.getByText('10:30–11:30')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /calendario').toEqual([])
  })

  test('configurações mostram o estado real das integrações', async ({ page }) => {
    await page.goto('/configuracoes')
    const section = page.getByRole('region', { name: 'Serviços disponíveis' })
    await expect(section.getByText('Arquivo ICS (exportar e importar)')).toBeVisible()
    await expect(section.getByText('Disponível').first()).toBeVisible()
    await expect(section.getByText('Catálogo de livros (Open Library)')).toBeVisible()
    await expect(section.getByText('Google Calendar')).toBeVisible()
    await expect(section.getByText('Aguardando configuração').first()).toBeVisible()
  })
})
