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
    await acionarBotao(panel.getByRole('button', { name: 'Agendar entrevista', exact: true }))
    await expect(page.getByText('Entrevista agendada.', { exact: true })).toBeVisible()
    await expect(panel.locator('li', { hasText: 'Gama — Analista' }).first()).toBeVisible()
    await expect(panel.getByText('Sala 2')).toBeVisible()

    await panel.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
    await panel.locator('#entrevista-quando').fill(localDateTime(-2))
    await acionarBotao(panel.getByRole('button', { name: 'Agendar entrevista', exact: true }))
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

  test('reagendar e arquivar preservam o histórico (LIFE-31)', async ({ page }) => {
    const panel = page.getByRole('region', { name: 'Entrevistas' })
    const texto = (valor: string) =>
      new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
        new Date(valor),
      )
    const antes = localDateTime(-2)
    const depois = localDateTime(5)
    await panel.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
    await panel.locator('#entrevista-quando').fill(antes)
    await panel.locator('#entrevista-notas').fill('Levar portfólio')
    await acionarBotao(panel.getByRole('button', { name: 'Agendar entrevista', exact: true }))
    const aguardando = panel.getByRole('list', { name: 'Aguardando o registro do desfecho' })
    const proximas = panel.getByRole('list', { name: 'Próximas' })
    const anteriores = panel.getByRole('list', { name: 'Anteriores' })
    const arquivadas = panel.getByRole('list', { name: 'Arquivadas' })

    await acionarBotao(aguardando.getByRole('button', { name: /^Reagendar entrevista/ }))
    const novaData = aguardando.getByLabel('Nova data e hora')
    await expect(novaData).toHaveValue(antes)
    await acionarBotao(aguardando.getByRole('button', { name: 'Salvar novo horário' }))
    await expect(panel.getByRole('alert')).toHaveText('Escolha um horário diferente do atual.')
    await novaData.fill(depois)
    await acionarBotao(aguardando.getByRole('button', { name: 'Salvar novo horário' }))
    await expect(panel.getByText(/^Entrevista de Gama — Analista reagendada para/)).toBeVisible()
    await expect(aguardando).toHaveCount(0)
    await expect(proximas).toContainText(`Horários anteriores: ${texto(antes)}`)

    // Segundo reagendamento, de volta ao passado: os dois horários ficam.
    await acionarBotao(proximas.getByRole('button', { name: /^Reagendar entrevista/ }))
    await proximas.getByLabel('Nova data e hora').fill(localDateTime(-1))
    await acionarBotao(proximas.getByRole('button', { name: 'Salvar novo horário' }))
    const historico = `Horários anteriores: ${texto(antes)}; ${texto(depois)}`
    await expect(aguardando).toContainText(historico)
    await acionarBotao(aguardando.getByRole('button', { name: 'Marcar realizada' }))
    await expect(anteriores).toContainText('Realizada')

    await acionarBotao(anteriores.getByRole('button', { name: /^Arquivar entrevista/ }))
    await expect(anteriores).toHaveCount(0)
    await page.reload()
    await expect(arquivadas).toContainText(historico)
    await expect(arquivadas).toContainText('Realizada')
    await expect(arquivadas).toContainText('Levar portfólio')
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
    await panel.screenshot({ path: test.info().outputPath('entrevistas.png') })
    await acionarBotao(arquivadas.getByRole('button', { name: /^Reativar entrevista/ }))
    await expect(anteriores).toContainText(historico)
  })

  test('sem data válida, o agendamento não grava', async ({ page }) => {
    const panel = page.getByRole('region', { name: 'Entrevistas' })
    await panel.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
    await acionarBotao(panel.getByRole('button', { name: 'Agendar entrevista', exact: true }))
    await expect(page.getByText('Informe a data e a hora da entrevista.')).toBeVisible()
    await expect(page.getByText('Entrevista agendada.', { exact: true })).toHaveCount(0)
  })
})
