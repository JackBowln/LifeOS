import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  abrirFormulario,
  acaoDe,
  acionarBotao,
  aviso,
  enviarFolha,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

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
    await expect(page.getByText('Nenhum curso. Toque em Novo curso')).toBeVisible()
    await expect(page.locator('main form')).toHaveCount(0)
    let folha = await abrirFormulario(page, 'Novo curso')
    await acionarBotao(folha.getByRole('button', { name: 'Criar curso' }))
    await expect(folha.getByRole('alert')).toHaveText('Informe o nome')
    await folha.locator('#estudos-nome').fill('Estatística')
    await folha.locator('#estudos-tipo').selectOption('faculdade')
    await folha.locator('#estudos-prazo').fill(todayLisbon(30))
    await enviarFolha(page, 'Criar curso')
    await expect(aviso(page)).toContainText('Curso criado.')
    await expect(deadlines.getByText('Prazo final')).toBeVisible()

    await acionarBotao(page.getByRole('button', { name: 'Etapas do curso Estatística' }))
    const steps = page.getByRole('list', { name: 'Etapas de Estatística' })

    folha = await abrirFormulario(page, 'Nova etapa de Estatística', 'Nova etapa')
    await folha.getByLabel('Tipo de etapa').selectOption('prazo')
    await folha.getByLabel('O que é').fill('Trabalho 1')
    await acionarBotao(folha.getByRole('button', { name: 'Adicionar etapa' }))
    await expect(folha.getByRole('alert')).toHaveText('Informe a data do prazo')
    await folha.getByLabel('Data').fill(todayLisbon(-2))
    await enviarFolha(page, 'Adicionar etapa')
    await expect(steps.getByText('Trabalho 1')).toBeVisible()
    await expect(deadlines.getByText('atrasado há 2 dias')).toBeVisible()

    folha = await abrirFormulario(page, 'Nova etapa de Estatística', 'Nova etapa')
    await folha.getByLabel('Tipo de etapa').selectOption('avaliacao')
    await folha.getByLabel('O que é').fill('Prova 1')
    await folha.getByLabel('Nota ou resultado').fill('16 em 20')
    await folha.getByLabel('Situação').selectOption('concluida')
    await enviarFolha(page, 'Adicionar etapa')
    await expect(steps.getByText('16 em 20')).toBeVisible()
    await expect(page.getByText('1 de 2 etapas (50%)')).toBeVisible()

    await acionarBotao(steps.getByRole('button', { name: 'Cumprido: Trabalho 1' }))
    await expect(page.getByText('2 de 2 etapas (100%)')).toBeVisible()
    await expect(deadlines.getByText('Trabalho 1')).toBeHidden()

    await acionarBotao(steps.getByRole('button', { name: 'Excluir: Prova 1' }))
    await expect(page.getByText('1 de 1 etapas (100%)')).toBeVisible()
    await acionarBotao(page.getByRole('button', { name: 'Desfazer' }))
    await expect(page.getByText('2 de 2 etapas (100%)')).toBeVisible()

    folha = await abrirFormulario(page, 'Editar: Prova 1', 'Editar etapa')
    await folha.getByLabel('Nota ou resultado').fill('17 em 20')
    await enviarFolha(page, 'Salvar etapa')
    await expect(steps.getByText('17 em 20')).toBeVisible()
    await conferirPagina(page, 'curso')

    await acaoDe(page, 'Estatística', 'Arquivar')
    await expect(deadlines.getByText('Nenhum prazo em aberto')).toBeVisible()
    await acionarBotao(page.getByRole('button', { name: 'Arquivados' }))
    await acionarBotao(page.getByRole('button', { name: 'Reativar curso Estatística' }))
    await expect(page.getByText('de volta aos cursos em andamento')).toBeVisible()
    await acionarBotao(page.getByRole('button', { name: 'Em andamento' }))
    await page.reload()
    await expect(page.getByText('2 de 2 etapas (100%)')).toBeVisible()
  })

  test('carta de condução acompanha aulas em relação à meta e exames', async ({ page }) => {
    let folha = await abrirFormulario(page, 'Novo curso')
    await expect(folha.locator('#estudos-teoricas')).toHaveCount(0)
    await folha.locator('#estudos-tipo').selectOption('conducao')
    await folha.locator('#estudos-nome').fill('Carta B')
    await folha.locator('#estudos-teoricas').fill('20')
    await enviarFolha(page, 'Criar curso')

    await acionarBotao(page.getByRole('button', { name: 'Etapas do curso Carta B' }))
    const novaEtapa = () => abrirFormulario(page, 'Nova etapa de Carta B', 'Nova etapa')
    const steps = page.getByRole('list', { name: 'Etapas de Carta B' })
    const row = (label: string) =>
      page.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) })
    await expect(row('Exame teórico')).toContainText('Não marcado')

    folha = await novaEtapa()
    await folha.getByLabel('Quantidade de aulas').fill('10')
    await folha.getByLabel('Situação').selectOption('concluida')
    await enviarFolha(page, 'Adicionar etapa')
    await expect(row('Aulas teóricas')).toContainText('10 de 20 aulas')
    await expect(row('Aulas práticas')).toContainText('0 aulas')

    const first = todayLisbon(5)
    folha = await novaEtapa()
    await folha.getByLabel('Tipo de etapa').selectOption('exame-teorico')
    await folha.getByLabel('Data').fill(first)
    await enviarFolha(page, 'Adicionar etapa')
    await expect(row('Exame teórico')).toContainText(`Marcado para ${br(first)}`)

    await acionarBotao(steps.getByRole('button', { name: 'Reprovado: Exame teórico' }))
    await expect(row('Exame teórico')).toContainText(`Reprovado em ${br(first)}`)
    const second = todayLisbon(20)
    // A folha volta com o tipo da última etapa.
    folha = await novaEtapa()
    await expect(folha.getByLabel('Tipo de etapa')).toHaveValue('exame-teorico')
    await folha.getByLabel('Data').fill(second)
    await enviarFolha(page, 'Adicionar etapa')
    await expect(row('Exame teórico')).toContainText('(1 reprovação)')
    await acionarBotao(steps.getByRole('button', { name: 'Aprovado: Exame teórico' }))
    await expect(row('Exame teórico')).toContainText(`Aprovado em ${br(second)}`)
    await conferirPagina(page, 'carta')
  })
})
