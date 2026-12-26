import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  abrirFormulario,
  acionarBotao,
  aviso,
  criarCandidatura,
  enviarFolha,
  responder,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

/** Valor de datetime-local (AAAA-MM-DDTHH:MM, horário local) para `daysFromNow` dias. */
function localDateTime(daysFromNow: number): string {
  const date = new Date(Date.now() + daysFromNow * 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Agenda pela folha uma entrevista da candidatura criada no início de cada teste. */
async function agendar(page: Page, quando: string, local = '', notas = ''): Promise<void> {
  const folha = await abrirFormulario(page, 'Agendar entrevista')
  await folha.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
  await folha.locator('#entrevista-quando').fill(quando)
  await folha.locator('#entrevista-local').fill(local)
  await folha.locator('#entrevista-notas').fill(notas)
  await enviarFolha(page, 'Agendar')
  await expect(aviso(page)).toContainText('Entrevista agendada.')
}

test.describe('Fase 5: entrevistas de candidaturas', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('entrevistas'))
    await page.goto('/carreira')
    await criarCandidatura(page, { empresa: 'Gama', vaga: 'Analista', etapa: 'aplicada' })
    await page.getByRole('tab', { name: 'Entrevistas' }).click()
    await expect(page).toHaveURL(/aba=entrevistas/)
  })

  test('agenda entrevista futura; entrevista passada pede o desfecho', async ({ page }) => {
    const panel = page.getByRole('region', { name: 'Entrevistas' })

    await agendar(page, localDateTime(3), 'Sala 2')
    await expect(panel.locator('li', { hasText: 'Gama — Analista' }).first()).toBeVisible()
    await expect(panel.getByText('Sala 2')).toBeVisible()

    await agendar(page, localDateTime(-2))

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
    await agendar(page, antes, '', 'Levar portfólio')
    const aguardando = panel.getByRole('list', { name: 'Aguardando o registro do desfecho' })
    const proximas = panel.getByRole('list', { name: 'Próximas' })
    const anteriores = panel.getByRole('list', { name: 'Anteriores' })
    const arquivadas = panel.getByRole('list', { name: 'Arquivadas' })

    const nome = (valor: string) => `Mais ações da entrevista: Gama — Analista, ${texto(valor)}`
    const menu = async (valor: string, acao: string) => {
      await acionarBotao(panel.getByRole('button', { name: nome(valor) }))
      await acionarBotao(page.getByRole('menuitem', { name: acao }))
    }
    await menu(antes, 'Reagendar')
    const folha = page.getByRole('dialog', { name: 'Reagendar entrevista' })
    const novaData = folha.getByLabel('Nova data e hora')
    await expect(novaData).toHaveValue(antes)
    await acionarBotao(folha.getByRole('button', { name: 'Salvar novo horário' }))
    await expect(folha.getByRole('alert')).toHaveText('Escolha um horário diferente do atual.')
    await novaData.fill(depois)
    await enviarFolha(page, 'Salvar novo horário')
    await expect(aviso(page)).toContainText('Entrevista de Gama — Analista reagendada para')
    await expect(aguardando).toHaveCount(0)
    await expect(proximas).toContainText(`Horários anteriores: ${texto(antes)}`)

    // Segundo reagendamento, de volta ao passado: os dois horários ficam.
    const ontem = localDateTime(-1)
    await menu(depois, 'Reagendar')
    await novaData.fill(ontem)
    await enviarFolha(page, 'Salvar novo horário')
    const historico = `Horários anteriores: ${texto(antes)}; ${texto(depois)}`
    await expect(aguardando).toContainText(historico)
    await acionarBotao(aguardando.getByRole('button', { name: 'Marcar realizada' }))
    await expect(anteriores).toContainText('Realizada')

    await menu(ontem, 'Arquivar')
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
    const folha = await abrirFormulario(page, 'Agendar entrevista')
    await folha.locator('#entrevista-candidatura').selectOption({ label: 'Gama — Analista' })
    await acionarBotao(folha.getByRole('button', { name: 'Agendar', exact: true }))
    await expect(folha.getByRole('alert')).toHaveText('Informe a data e a hora da entrevista.')
    await acionarBotao(folha.getByRole('button', { name: 'Cancelar' }))
    await responder(page, 'Descartar')
    await expect(page.getByText('Nenhuma entrevista agendada.')).toBeVisible()
  })
})
