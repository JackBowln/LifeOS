import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Fase 5: foco e pausas', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('foco'))
    await page.goto('/foco')
  })

  test('foco: pausar, retomar, cancelar e ajustar o tempo com motivo', async ({ page }) => {
    await page.locator('#foco-assunto').fill('Relatório')
    await page.getByRole('button', { name: 'Iniciar foco' }).click()
    await expect(page.getByText('Foco iniciado: 25 minutos.')).toBeVisible()
    // O cronômetro conta a partir do instante de início: logo após iniciar, ainda perto de 25 min.
    await expect(page.getByLabel('Tempo restante')).toHaveText(/^(24|25):\d{2}$/)

    await page.getByRole('button', { name: 'Pausar' }).click()
    await expect(page.getByText('Bloco pausado. O tempo parou.')).toBeVisible()
    await expect(page.getByText(/· Pausado/)).toBeVisible()

    await page.getByRole('button', { name: 'Retomar' }).click()
    await expect(page.getByText('Bloco retomado.')).toBeVisible()

    await page.getByRole('button', { name: 'Cancelar bloco' }).click()
    await expect(page.getByText(/Bloco cancelado/)).toBeVisible()
    await expect(page.getByText('Foco: Relatório').first()).toBeVisible()

    // Ajuste auditado: 10 minutos com motivo entra no histórico e no resumo de hoje.
    await page.getByRole('button', { name: /Ajustar tempo de Foco: Relatório/ }).click()
    await page.locator('[id^="ajuste-min-"]').fill('10')
    await page.locator('[id^="ajuste-motivo-"]').fill('Esqueci de iniciar')
    await page.getByRole('button', { name: 'Salvar ajuste' }).click()
    await expect(page.getByText('Ajuste registrado no histórico.')).toBeVisible()
    await expect(page.getByText('1 ajuste', { exact: false }).first()).toBeVisible()
    await expect(page.locator('p', { hasText: 'Hoje:' })).toContainText('10 min')
    await expect(page.locator('p', { hasText: 'Hoje:' })).toContainText('1 sessão')

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /foco').toEqual([])
  })

  test('pausa: não entra no tempo de foco e enquanto houver sessão não inicia outra', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Iniciar pausa' }).click()
    await expect(page.getByText(/^Pausa · Em andamento/)).toBeVisible()
    // Com uma sessão em andamento, o formulário de foco some: só se encerra o bloco atual.
    await expect(page.getByRole('button', { name: 'Iniciar foco' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Cancelar bloco' }).click()
    await expect(page.getByRole('button', { name: 'Iniciar foco' })).toBeVisible()
    await expect(page.locator('p', { hasText: 'Hoje:' })).toContainText('0 sessões')
    await expect(page.getByText('Pausa', { exact: true }).first()).toBeVisible()
  })

  test('sessões ligadas a tarefa e projeto somam cada minuto uma vez (LIFE-35)', async ({
    page,
  }) => {
    await page.goto('/projetos')
    await page.locator('#projeto-titulo').fill('Férias de julho')
    await page.locator('#projeto-modelo').selectOption('viagem')
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado com 5 tarefas/)
    await page.goto('/foco')

    const ligar = page.getByLabel('Tarefa ou projeto (opcional)')
    /** Inicia ligado à opção, cancela e lança os minutos por ajuste, sem esperar o relógio. */
    const registrar = async (opcao: string, assunto: string, minutos: string) => {
      await page.locator('#foco-assunto').fill(assunto)
      await ligar.selectOption({ label: opcao })
      await page.getByRole('button', { name: 'Iniciar foco' }).click()
      await expect(page.getByText(`Foco: ${assunto} · Em andamento`)).toBeVisible()
      // A tela mostra o bloco antes da confirmação do servidor; recarregar antes dela o perderia.
      await expect(page.getByText('Foco iniciado: 25 minutos.')).toBeVisible()
      // Recarregar não perde a sessão nem a ligação, e não deixa iniciar outra por cima.
      await page.reload()
      await expect(page.getByText(/Projeto: Férias de julho$/).first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'Iniciar foco' })).toHaveCount(0)
      await page.getByRole('button', { name: 'Cancelar bloco' }).click()
      await page.getByRole('button', { name: `Ajustar tempo de Foco: ${assunto}` }).click()
      await page.locator('[id^="ajuste-min-"]').fill(minutos)
      await page.locator('[id^="ajuste-motivo-"]').fill('Teste')
      await page.getByRole('button', { name: 'Salvar ajuste' }).click()
      await expect(page.getByText('Ajuste registrado no histórico.')).toBeVisible()
    }
    await registrar('Reservar hospedagem', 'Comparar hotéis', '10')
    await registrar('Férias de julho', 'Definir datas', '5')

    const grupos = page.getByRole('region', { name: 'Por projeto e tarefa' })
    // 10 da tarefa + 5 do projeto = 15, e não 25.
    await expect(grupos.getByText('Projeto: Férias de julho').locator('..')).toContainText('15 min')
    await expect(grupos.getByText('Reservar hospedagem').locator('..')).toContainText('10 min')
    await expect(grupos.getByText('Desde o início: 15 min')).toBeVisible()
    await expect(page.locator('p', { hasText: 'Hoje:' })).toContainText('15 min')
    await expect(
      page.getByText('Tarefa: Reservar hospedagem · Projeto: Férias de julho'),
    ).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /foco com ligações').toEqual([])
    if (process.env.CAPTURA)
      await page.screenshot({
        path: `${process.env.CAPTURA}/life35-${test.info().project.name}.png`,
        fullPage: true,
      })
  })
})
