import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  EMULATOR_ADMIN,
  abrirFormulario,
  acaoDe,
  acionarBotao,
  aviso,
  convidar,
  criarEspaco,
  enviarFolha,
  organizarHoje,
  responder,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
  criarTarefa,
} from './fixtures'

const semViolacoes = async (page: Page) => {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(resultado.violations).toEqual([])
}

interface Periodo {
  tipo?: string
  nome?: string
  inicio: string
  fim?: string
  nota?: string
}

async function preencher(page: Page, dados: Periodo): Promise<Locator> {
  const folha = await abrirFormulario(page, 'Registrar período')
  await folha.getByLabel('Tipo').selectOption({ label: dados.tipo ?? 'Folga' })
  await folha.getByLabel('Seu nome neste espaço').fill(dados.nome ?? 'Ana')
  await folha.getByLabel('Primeiro dia').fill(dados.inicio)
  await folha.getByLabel('Último dia').fill(dados.fim ?? '')
  await folha.getByLabel('Nota (opcional)').fill(dados.nota ?? '')
  return folha
}

async function registrar(page: Page, dados: Periodo): Promise<void> {
  const folha = await preencher(page, dados)
  await enviarFolha(page, 'Registrar')
  await expect(folha).toHaveCount(0)
  await expect(aviso(page)).toContainText('Período registrado.')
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

    // Abre pelos dias, sem formulário aberto (LIFE-103).
    await expect(page.locator('main form')).toHaveCount(0)
    const folha = await preencher(page, { inicio: todayLisbon(3), fim: todayLisbon(1) })
    await acionarBotao(folha.getByRole('button', { name: 'Registrar' }))
    await expect(folha.getByRole('alert')).toHaveText('A data final não pode ser antes da inicial')
    await acionarBotao(folha.getByRole('button', { name: 'Cancelar' }))
    await responder(page, 'Descartar')

    await registrar(page, {
      tipo: 'Trabalho',
      nome: 'Ana',
      inicio: todayLisbon(),
      fim: todayLisbon(4),
    })
    // O nome usado neste espaço volta na folha seguinte.
    await abrirFormulario(page, 'Registrar período')
    await expect(folha.getByLabel('Seu nome neste espaço')).toHaveValue('Ana')
    await acionarBotao(folha.getByRole('button', { name: 'Cancelar' }))
    await registrar(page, { inicio: todayLisbon(2), nota: 'Médico' })
    await expect(dia(page, 2)).toContainText('De folga: Ana (você): Médico')
    await expect(dia(page, 2)).not.toContainText('Trabalhando')
    await expect(dia(page, 1)).toContainText('Trabalhando: Ana (você)')
    await expect(dia(page, 5)).toContainText('Nada registrado')

    const meus = page.getByRole('list', { name: 'Meus períodos' })
    await acionarBotao(meus.getByRole('button', { name: /^Editar Folga/ }))
    const edicao = page.getByRole('dialog', { name: 'Editar período' })
    await expect(edicao.getByLabel('Nota (opcional)')).toHaveValue('Médico')
    await edicao.getByLabel('Último dia').fill(todayLisbon(3))
    await enviarFolha(page, 'Salvar período')
    await expect(aviso(page)).toContainText('Período salvo.')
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
    await criarEspaco(page, 'Família')
    const editor = await (await browser.newContext()).newPage()
    const leitor = await (await browser.newContext()).newPage()
    await convidar(page, editor, 'editor')
    await convidar(page, leitor, 'viewer')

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
    await criarTarefa(page, 'Regar as plantas', { prazo: todayLisbon() })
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

  test('quem sai do espaço leva as próprias folgas, e as dos outros ficam (LIFE-93)', async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    await signUpAndEnter(page, uniqueEmail('folgas-fica'))
    await criarEspaco(page, 'Família')
    const outra = await (await browser.newContext()).newPage()
    await convidar(page, outra, 'editor')
    await page.goto('/folgas')
    await registrar(page, { nome: 'Ana', inicio: todayLisbon() })
    await outra.goto('/folgas')
    await registrar(outra, { nome: 'Bruno', inicio: todayLisbon() })
    await registrar(outra, { nome: 'Bruno', inicio: todayLisbon(2) })

    // O que há no banco, e não só na tela: a página já escondia quem saiu.
    const nomes = async () => {
      const resposta = await page.request.post(
        'http://127.0.0.1:8080/v1/projects/demo-lifeos/databases/(default)/documents:runQuery',
        {
          headers: EMULATOR_ADMIN,
          data: {
            structuredQuery: {
              from: [{ collectionId: 'scheduleEntries', allDescendants: true }],
            },
          },
        },
      )
      const espaco = await page.evaluate(() => localStorage.getItem('lifeos.activeSpace.v1'))
      const linhas = (await resposta.json()) as {
        document?: { name: string; fields: { personName: { stringValue: string } } }
      }[]
      return linhas
        .filter(({ document }) => espaco && document?.name.includes(`/${espaco}/`))
        .map(({ document }) => document!.fields.personName.stringValue)
        .sort()
    }
    await expect.poll(nomes).toEqual(['Ana', 'Bruno', 'Bruno'])

    await outra.goto('/espacos')
    await acionarBotao(
      outra
        .getByRole('listitem')
        .filter({ hasText: 'Família' })
        .getByRole('button', { name: 'Sair', exact: true }),
    )
    await expect(outra.getByRole('alertdialog')).toContainText('As folgas que você registrou nele')
    await responder(outra, 'Sair do espaço')
    await expect(outra.getByText('Você saiu do espaço.')).toBeVisible({ timeout: 15_000 })
    expect(await nomes()).toEqual(['Ana'])
    await page.reload()
    await expect(dia(page, 0)).toContainText('De folga: Ana (você)')
    await outra.context().close()
  })

  test('importa de texto e de planilha: confere antes, cancelar não grava (LIFE-92)', async ({
    page,
  }, info) => {
    await signUpAndEnter(page, uniqueEmail('folgas-importar'))
    await page.goto('/folgas')
    const importar = page.getByRole('dialog', { name: 'Importar folgas' })
    const abrirImportacao = async () => {
      await acaoDe(page, 'Folgas', 'Importar de texto ou planilha')
      await importar.getByLabel('Seu nome neste espaço').fill('Ana')
    }
    const entendidos = importar.getByRole('list', { name: 'Períodos entendidos' })
    const br = (data: string) => data.split('-').reverse().join('/')
    const texto = [
      'Minhas folgas:',
      `Folga de ${br(todayLisbon(1))} a ${br(todayLisbon(2))} (Natal)`,
      `Bruno: folga ${br(todayLisbon(3))}`,
      `Trabalho ${br(todayLisbon(4))}`,
    ].join('\n')
    const ler = async () => {
      await abrirImportacao()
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
    await responder(page, 'Descartar')
    await expect(importar).toHaveCount(0)
    await page.reload()
    await expect(page.getByText('Nenhum período seu de hoje em diante.')).toBeVisible()

    await ler()
    await enviarFolha(page, 'Registrar 2 períodos')
    await expect(aviso(page)).toContainText('2 períodos importados.')
    await expect(dia(page, 1)).toContainText('De folga: Ana (você): Natal')
    await expect(dia(page, 3)).toContainText('Nada registrado')
    await expect(dia(page, 4)).toContainText('Trabalhando: Ana (você)')

    // Planilha com células de data de verdade; na segunda leitura, os dela já estão registrados.
    const enviar = () =>
      importar
        .getByLabel(/Ou escolha um arquivo/)
        .setInputFiles(join(import.meta.dirname, 'fixtures/folgas.xlsx'))
    await abrirImportacao()
    await enviar()
    await expect(entendidos.getByRole('listitem').first()).toContainText(
      'Folga, 07/01/2030 a 09/01/2030: Viagem',
    )
    await expect(entendidos.getByRole('checkbox', { name: /Bruno/ })).not.toBeChecked()
    await enviarFolha(page, 'Registrar 2 períodos')
    await expect(
      page.getByRole('list', { name: 'Meus períodos' }).getByRole('listitem'),
    ).toHaveCount(4)
    await abrirImportacao()
    await enviar()
    await expect(entendidos.getByText('Já registrado ou repetido.')).toHaveCount(2)
    await expect(importar.getByRole('button', { name: 'Registrar 0 períodos' })).toBeDisabled()
  })
})
