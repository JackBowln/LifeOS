import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  acionarBotao,
  confirmEmail,
  organizarHoje,
  responder,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

const semViolacoes = async (page: Page) => {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(resultado.violations).toEqual([])
}

async function registrar(
  page: Page,
  dados: { tipo?: string; nome?: string; inicio: string; fim?: string; nota?: string },
): Promise<void> {
  const form = page.getByRole('region', { name: 'Registrar período' })
  await form.getByLabel('Tipo').selectOption({ label: dados.tipo ?? 'Folga' })
  if (dados.nome) await form.getByLabel('Seu nome neste espaço').fill(dados.nome)
  await form.getByLabel('Primeiro dia').fill(dados.inicio)
  await form.getByLabel('Último dia').fill(dados.fim ?? '')
  await form.getByLabel('Nota (opcional)').fill(dados.nota ?? '')
  await acionarBotao(form.getByRole('button', { name: 'Registrar' }))
}

/** Cria o convite no espaço e devolve a página da pessoa que o aceitou. */
async function convidar(page: Page, outra: Page, papel: RegExp): Promise<void> {
  const email = uniqueEmail('folgas-convidado')
  await page.goto('/espacos')
  await page.getByLabel('E-mail da pessoa').fill(email)
  const papeis = page.locator('#convite-papel')
  await papeis.selectOption({
    label: (await papeis.locator('option').allInnerTexts()).find((texto) => papel.test(texto))!,
  })
  await acionarBotao(page.getByRole('button', { name: 'Criar convite', exact: true }))
  await expect(page.getByLabel('Link do convite')).toHaveValue(/convite/, { timeout: 15_000 })
  const convite = await page.getByLabel('Link do convite').inputValue()
  await signUpAndEnter(outra, email)
  await confirmEmail(outra, email)
  await outra.goto(convite)
  await outra.getByRole('button', { name: 'Já confirmei o e-mail' }).click()
  await expect(outra.getByRole('status').first()).toBeVisible({ timeout: 15_000 })
}

const dia = (page: Page, indice: number) =>
  page.getByRole('list', { name: 'Dias' }).getByRole('listitem').nth(indice)

test.describe('Folgas (LIFE-90)', () => {
  test('registra, edita e apaga períodos; a folga curta vale sobre o trabalho', async ({
    page,
  }) => {
    await signUpAndEnter(page, uniqueEmail('folgas'))
    await page.goto('/folgas')
    await expect(page.getByText('Você está no espaço pessoal')).toBeVisible()
    await expect(dia(page, 0)).toContainText('Nada registrado')

    await registrar(page, { inicio: todayLisbon(3), fim: todayLisbon(1) })
    await expect(page.getByRole('alert')).toHaveText('A data final não pode ser antes da inicial')

    await registrar(page, {
      tipo: 'Trabalho',
      nome: 'Ana',
      inicio: todayLisbon(),
      fim: todayLisbon(4),
    })
    await expect(page.getByText('Período registrado.')).toBeVisible()
    await expect(page.getByLabel('Seu nome neste espaço')).toHaveValue('Ana')
    await registrar(page, { inicio: todayLisbon(2), nota: 'Médico' })
    await expect(dia(page, 2)).toContainText('De folga: Ana (você): Médico')
    await expect(dia(page, 2)).not.toContainText('Trabalhando')
    await expect(dia(page, 1)).toContainText('Trabalhando: Ana (você)')
    await expect(dia(page, 5)).toContainText('Nada registrado')

    const meus = page.getByRole('list', { name: 'Meus períodos' })
    await acionarBotao(meus.getByRole('button', { name: /^Editar Folga/ }))
    const edicao = page.getByRole('region', { name: 'Editar período' })
    await expect(edicao.getByLabel('Nota (opcional)')).toHaveValue('Médico')
    await edicao.getByLabel('Último dia').fill(todayLisbon(3))
    await acionarBotao(edicao.getByRole('button', { name: 'Salvar período' }))
    await expect(page.getByText('Período salvo.')).toBeVisible()
    await expect(dia(page, 3)).toContainText('De folga')

    await acionarBotao(page.getByRole('button', { name: '7 dias depois' }))
    await expect(dia(page, 0)).toContainText('Nada registrado')
    await acionarBotao(page.getByRole('button', { name: 'Voltar para hoje' }))
    await semViolacoes(page)

    await acionarBotao(meus.getByRole('button', { name: /^Apagar Folga/ }))
    await responder(page, 'Apagar período')
    await expect(dia(page, 2)).toContainText('Trabalhando: Ana (você)')
    await page.reload()
    await expect(meus.getByRole('listitem')).toHaveCount(1)
  })

  test('no espaço, cada pessoa só mexe nas próprias; leitor só vê; o Hoje mostra', async ({
    page,
    browser,
  }, info) => {
    test.setTimeout(120_000)
    await signUpAndEnter(page, uniqueEmail('folgas-dona'))
    await page.goto('/espacos')
    await page.getByLabel('Nome do espaço').fill('Família')
    await acionarBotao(page.getByRole('button', { name: 'Criar espaço', exact: true }))
    await expect(page.getByRole('status')).toHaveText(/Espaço criado/, { timeout: 15_000 })
    const editor = await (await browser.newContext()).newPage()
    const leitor = await (await browser.newContext()).newPage()
    await convidar(page, editor, /editor/i)
    await convidar(page, leitor, /leitor/i)

    await page.goto('/folgas')
    await registrar(page, { nome: 'Ana', inicio: todayLisbon(), nota: 'Férias' })
    await expect(dia(page, 0)).toContainText('De folga: Ana (você): Férias')

    await editor.goto('/folgas')
    await registrar(editor, { nome: 'Bruno', inicio: todayLisbon(), fim: todayLisbon(1) })
    await expect(dia(editor, 0)).toContainText('De folga: Ana: Férias; Bruno (você)')
    await expect(
      editor.getByRole('list', { name: 'Meus períodos' }).getByRole('listitem'),
    ).toHaveCount(1)
    await expect(editor.getByRole('button', { name: /^Editar/ })).toHaveCount(1)

    // A dona vê a folga chegar sem recarregar e também não tem botões para ela.
    await expect(dia(page, 1)).toContainText('De folga: Bruno')
    await expect(page.getByRole('button', { name: /^(Editar|Apagar)/ })).toHaveCount(2)
    if (process.env.CAPTURA)
      await page.screenshot({
        path: `${process.env.CAPTURA}/life90-${info.project.name}.png`,
        fullPage: true,
      })

    await leitor.goto('/folgas')
    await expect(dia(leitor, 0)).toContainText('De folga: Ana: Férias; Bruno')
    await expect(leitor.getByText('Seu papel neste espaço é de leitor')).toBeVisible()
    await expect(leitor.getByRole('button', { name: /^(Editar|Apagar|Registrar)/ })).toHaveCount(0)

    // O leitor vê a faixa do espaço, sem poder concluir (LIFE-99).
    await page.goto('/tarefas')
    await page.locator('#tarefa-titulo').fill('Regar as plantas')
    await page.locator('#tarefa-prazo').fill(todayLisbon())
    await acionarBotao(page.getByRole('button', { name: 'Adicionar tarefa', exact: true }))
    await expect(page.getByRole('heading', { name: 'Regar as plantas' })).toBeVisible()
    await leitor.goto('/hoje')
    const faixa = leitor.getByRole('list', { name: 'Tarefas atrasadas e para hoje' })
    await expect(faixa.getByRole('listitem')).toContainText('Regar as plantas')
    await expect(faixa.getByRole('button')).toHaveCount(0)
    const bloco = leitor.getByTestId('widget-folgas')
    await expect(bloco.getByRole('listitem')).toHaveText([/Ana\s*Férias/, /Bruno/])
    await semViolacoes(leitor)
    await organizarHoje(leitor, () =>
      leitor.getByRole('button', { name: 'Esconder Quem está de folga' }).click(),
    )
    await expect(bloco).toHaveCount(0)
  })

  test('importa de texto e de planilha: confere antes, cancelar não grava (LIFE-92)', async ({
    page,
  }, info) => {
    await signUpAndEnter(page, uniqueEmail('folgas-importar'))
    await page.goto('/folgas')
    await page.getByLabel('Seu nome neste espaço').fill('Ana')
    const importar = page.getByRole('region', { name: 'Importar de um texto ou planilha' })
    const entendidos = importar.getByRole('list', { name: 'Períodos entendidos' })
    const br = (data: string) => data.split('-').reverse().join('/')
    const texto = [
      'Minhas folgas:',
      `Folga de ${br(todayLisbon(1))} a ${br(todayLisbon(2))} (Natal)`,
      `Bruno: folga ${br(todayLisbon(3))}`,
      `Trabalho ${br(todayLisbon(4))}`,
    ].join('\n')
    const ler = async () => {
      await importar.getByLabel('Texto com as folgas').fill(texto)
      await acionarBotao(importar.getByRole('button', { name: 'Ler o texto' }))
      await expect(entendidos.getByRole('listitem')).toHaveCount(3)
    }

    await ler()
    await expect(importar.getByRole('list', { name: 'Linhas não reconhecidas' })).toContainText(
      'Linha 1: Minhas folgas:',
    )
    await expect(entendidos.getByRole('checkbox', { name: /Bruno/ })).not.toBeChecked()
    await semViolacoes(page)
    if (process.env.CAPTURA)
      await page.screenshot({
        path: `${process.env.CAPTURA}/life92-${info.project.name}.png`,
        fullPage: true,
      })
    await acionarBotao(importar.getByRole('button', { name: 'Cancelar' }))
    await expect(entendidos).toHaveCount(0)
    await page.reload()
    await expect(page.getByText('Nenhum período seu de hoje em diante.')).toBeVisible()

    await page.getByLabel('Seu nome neste espaço').fill('Ana')
    await ler()
    await acionarBotao(importar.getByRole('button', { name: 'Registrar 2 períodos' }))
    await expect(importar.getByText('2 períodos importados.')).toBeVisible()
    await expect(dia(page, 1)).toContainText('De folga: Ana (você): Natal')
    await expect(dia(page, 3)).toContainText('Nada registrado')
    await expect(dia(page, 4)).toContainText('Trabalhando: Ana (você)')

    // Planilha com células de data de verdade; na segunda leitura, os dela já estão registrados.
    const enviar = () =>
      importar
        .getByLabel(/Ou escolha um arquivo/)
        .setInputFiles(join(import.meta.dirname, 'fixtures/folgas.xlsx'))
    await enviar()
    await expect(entendidos.getByRole('listitem').first()).toContainText(
      'Folga, 07/01/2030 a 09/01/2030: Viagem',
    )
    await expect(entendidos.getByRole('checkbox', { name: /Bruno/ })).not.toBeChecked()
    await acionarBotao(importar.getByRole('button', { name: 'Registrar 2 períodos' }))
    await expect(
      page.getByRole('list', { name: 'Meus períodos' }).getByRole('listitem'),
    ).toHaveCount(4)
    // A lista mostra os períodos antes da confirmação do servidor.
    await expect(importar.getByText('2 períodos importados.')).toBeVisible()
    await enviar()
    await expect(entendidos.getByText('Já registrado ou repetido.')).toHaveCount(2)
    await expect(importar.getByRole('button', { name: 'Registrar 0 períodos' })).toBeDisabled()
  })
})
