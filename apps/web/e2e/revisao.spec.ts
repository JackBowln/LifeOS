import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  acionarBotao,
  criarHabito,
  criarTarefa,
  registrarLancamento,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
  usarTema,
} from './fixtures'

/** Primeiro e último dia da semana de hoje, como a tela escreve. */
function semana(primeiroDia: 0 | 1): string {
  const hoje = todayLisbon()
  const passados = (new Date(`${hoje}T00:00:00Z`).getUTCDay() - primeiroDia + 7) % 7
  const dia = (soma: number) =>
    new Date(Date.parse(`${hoje}T00:00:00Z`) + soma * 86_400_000)
      .toISOString()
      .slice(0, 10)
      .split('-')
      .reverse()
      .join('/')
  return `${dia(-passados)} a ${dia(6 - passados)}`
}

test('Revisão semanal: vazia sem números, e depois com os dados da semana (LIFE-68)', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('revisao'))
  await page.goto('/revisao')
  const secao = (name: string) => page.getByRole('region', { name, exact: true })
  const periodo = page.getByTestId('revisao-semana')

  await expect(secao('Tarefas')).toContainText('Nenhuma tarefa concluída')
  await expect(secao('Hábitos')).toContainText('Nenhum dia de hábito')
  await expect(secao('Foco')).toContainText('Nenhuma sessão de foco')
  await expect(secao('Finanças')).toContainText('Nenhum lançamento')
  await expect(page.locator('main dd')).toHaveCount(0)
  await expect(periodo).toContainText(semana(1))

  await criarTarefa(page, 'Pagar o condomínio', { coluna: 'done' })
  await criarTarefa(page, 'Comprar lâmpadas', { prazo: todayLisbon() })
  await page.goto('/habitos')
  await criarHabito(page, 'Caminhar')
  await acionarBotao(page.getByRole('button', { name: 'Marcar Caminhar como feito hoje' }))
  await expect(page.getByText('Sequência: 1 dia').first()).toBeVisible()
  await page.goto('/foco')
  await page.getByRole('button', { name: 'Iniciar foco' }).click()
  await page.getByRole('button', { name: 'Cancelar bloco' }).click()
  await expect(page.getByText(/Bloco cancelado/)).toBeVisible()
  await page.goto('/financas')
  await registrarLancamento(page, {
    tipo: 'despesa',
    valor: '42,50',
    categoria: 'Mercado',
    descricao: 'Feira',
  })

  await page.goto('/revisao')
  const valor = (nome: string, rotulo: string) =>
    secao(nome).locator('dl > div').filter({ hasText: rotulo }).locator('dd')
  await expect(valor('Tarefas', 'Concluídas')).toHaveText('1')
  await expect(valor('Tarefas', 'em aberto')).toHaveText('1')
  await secao('Tarefas').getByText('Ver concluídas').click()
  await expect(secao('Tarefas').getByText('Pagar o condomínio')).toBeVisible()
  await expect(secao('Hábitos')).toContainText('1 de 1 dia')
  await expect(valor('Foco', 'Sessões')).toHaveText('1')
  await expect(valor('Finanças', 'Despesas')).toContainText('42,50')

  for (const tema of ['light', 'dark'] as const) {
    await usarTema(page, tema)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações em /revisao (${tema})`).toEqual([])
  }

  // A semana anterior não herda nada desta.
  await acionarBotao(page.getByRole('button', { name: 'Semana anterior' }))
  await expect(page.locator('main dd')).toHaveCount(0)
  await acionarBotao(page.getByRole('button', { name: 'Próxima semana' }))
  await expect(valor('Tarefas', 'Concluídas')).toHaveText('1')

  await page.goto('/configuracoes?grupo=regiao')
  await page.getByLabel('Primeiro dia da semana').selectOption('sunday')
  await page.goto('/revisao')
  await expect(periodo).toContainText(semana(0))
})
