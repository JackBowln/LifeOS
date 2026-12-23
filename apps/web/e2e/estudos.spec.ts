import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { acionarBotao, signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

const br = (iso: string) => iso.split('-').reverse().join('/')

async function conferirPagina(page: Page, name: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(results.violations).toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  if (process.env.CAPTURAS)
    await page.locator('main').screenshot({
      path: `${process.env.CAPTURAS}/est-${name}-${test.info().project.name}.png`,
    })
}

test.describe('Estudos (LIFE-33)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('estudos'))
    await page.goto('/estudos')
  })

  test('curso com etapas, prazos, progresso e exclusão que se desfaz', async ({ page }) => {
    const deadlines = page.getByRole('region', { name: 'Próximos prazos' })
    await acionarBotao(page.getByRole('button', { name: 'Criar curso' }))
    await expect(page.getByRole('alert')).toHaveText('Informe o nome')

    await page.locator('#estudos-nome').fill('Estatística')
    await page.locator('#estudos-tipo').selectOption('faculdade')
    await page.locator('#estudos-prazo').fill(todayLisbon(30))
    await acionarBotao(page.getByRole('button', { name: 'Criar curso' }))
    await expect(page.getByText('Curso criado.')).toBeVisible()
    await expect(deadlines.getByText('Prazo final')).toBeVisible()

    await acionarBotao(page.getByRole('button', { name: 'Etapas do curso Estatística' }))
    const form = page.getByRole('form', { name: 'Etapa de Estatística' })
    const steps = page.getByRole('list', { name: 'Etapas de Estatística' })

    await form.getByLabel('Tipo de etapa').selectOption('prazo')
    await form.getByLabel('O que é').fill('Trabalho 1')
    await acionarBotao(form.getByRole('button', { name: 'Adicionar etapa' }))
    await expect(page.getByRole('alert')).toHaveText('Informe a data do prazo')
    await form.getByLabel('Data').fill(todayLisbon(-2))
    await acionarBotao(form.getByRole('button', { name: 'Adicionar etapa' }))
    // O que se digita logo depois não pode ser apagado pela limpeza do formulário.
    await expect(steps.getByText('Trabalho 1')).toBeVisible()
    await expect(deadlines.getByText('atrasado há 2 dias')).toBeVisible()

    await form.getByLabel('Tipo de etapa').selectOption('avaliacao')
    await form.getByLabel('O que é').fill('Prova 1')
    await form.getByLabel('Nota ou resultado').fill('16 em 20')
    await form.getByLabel('Situação').selectOption('concluida')
    await acionarBotao(form.getByRole('button', { name: 'Adicionar etapa' }))
    await expect(steps.getByText('16 em 20')).toBeVisible()
    await expect(page.getByText('1 de 2 etapas (50%)')).toBeVisible()

    await acionarBotao(steps.getByRole('button', { name: 'Cumprido: Trabalho 1' }))
    await expect(page.getByText('2 de 2 etapas (100%)')).toBeVisible()
    await expect(deadlines.getByText('Trabalho 1')).toBeHidden()

    await acionarBotao(steps.getByRole('button', { name: 'Excluir: Prova 1' }))
    await expect(page.getByText('1 de 1 etapas (100%)')).toBeVisible()
    await acionarBotao(page.getByRole('button', { name: 'Desfazer' }))
    await expect(page.getByText('2 de 2 etapas (100%)')).toBeVisible()

    await acionarBotao(steps.getByRole('button', { name: 'Editar: Prova 1' }))
    await expect(form.getByLabel('Tipo de etapa')).toBeFocused()
    await form.getByLabel('Nota ou resultado').fill('17 em 20')
    await acionarBotao(form.getByRole('button', { name: 'Salvar etapa' }))
    await expect(steps.getByText('17 em 20')).toBeVisible()
    await conferirPagina(page, 'curso')

    await acionarBotao(page.getByRole('button', { name: 'Arquivar curso Estatística' }))
    await expect(deadlines.getByText('Nenhum prazo em aberto')).toBeVisible()
    await acionarBotao(page.getByRole('button', { name: 'Arquivados' }))
    await acionarBotao(page.getByRole('button', { name: 'Reativar curso Estatística' }))
    await expect(page.getByText('de volta aos cursos em andamento')).toBeVisible()
    await acionarBotao(page.getByRole('button', { name: 'Em andamento' }))
    await page.reload()
    await expect(page.getByText('2 de 2 etapas (100%)')).toBeVisible()
  })

  test('carta de condução acompanha aulas em relação à meta e exames', async ({ page }) => {
    await expect(page.locator('#estudos-teoricas')).toBeHidden()
    await page.locator('#estudos-tipo').selectOption('conducao')
    await page.locator('#estudos-nome').fill('Carta B')
    await page.locator('#estudos-teoricas').fill('20')
    await acionarBotao(page.getByRole('button', { name: 'Criar curso' }))
    await expect(page.getByText('Curso criado.')).toBeVisible()

    await acionarBotao(page.getByRole('button', { name: 'Etapas do curso Carta B' }))
    const form = page.getByRole('form', { name: 'Etapa de Carta B' })
    const steps = page.getByRole('list', { name: 'Etapas de Carta B' })
    const row = (label: string) =>
      page.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) })
    await expect(row('Exame teórico')).toContainText('Não marcado')

    await form.getByLabel('Quantidade de aulas').fill('10')
    await form.getByLabel('Situação').selectOption('concluida')
    await acionarBotao(form.getByRole('button', { name: 'Adicionar etapa' }))
    await expect(row('Aulas teóricas')).toContainText('10 de 20 aulas')
    await expect(row('Aulas práticas')).toContainText('0 aulas')

    const first = todayLisbon(5)
    await form.getByLabel('Tipo de etapa').selectOption('exame-teorico')
    await form.getByLabel('Data').fill(first)
    await acionarBotao(form.getByRole('button', { name: 'Adicionar etapa' }))
    await expect(row('Exame teórico')).toContainText(`Marcado para ${br(first)}`)

    await acionarBotao(steps.getByRole('button', { name: 'Reprovado: Exame teórico' }))
    await expect(row('Exame teórico')).toContainText(`Reprovado em ${br(first)}`)
    const second = todayLisbon(20)
    await form.getByLabel('Data').fill(second)
    await acionarBotao(form.getByRole('button', { name: 'Adicionar etapa' }))
    await expect(row('Exame teórico')).toContainText('(1 reprovação)')
    await acionarBotao(steps.getByRole('button', { name: 'Aprovado: Exame teórico' }))
    await expect(row('Exame teórico')).toContainText(`Aprovado em ${br(second)}`)
    await conferirPagina(page, 'carta')
  })
})
