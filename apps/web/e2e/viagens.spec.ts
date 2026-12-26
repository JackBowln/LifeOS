import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  abrirFormulario,
  acaoDe,
  acionarBotao,
  aviso,
  enviarFolha,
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

const lista = (page: Page) => page.getByRole('list', { name: 'Viagens', exact: true })

async function planejar(
  page: Page,
  item: {
    oque: string
    dia?: string
    hora?: string
    local?: string
    custo?: string
    erro?: string
  },
): Promise<void> {
  const folha = await abrirFormulario(
    page,
    'Novo item no roteiro de Fim de ano no Porto',
    'Novo item do roteiro',
  )
  await folha.getByLabel('O que está planejado').fill(item.oque)
  await folha.getByLabel('Dia (opcional)').fill(item.dia ?? '')
  await folha.getByLabel('Hora (opcional)').fill(item.hora ?? '')
  await folha.getByLabel('Local (opcional)').fill(item.local ?? '')
  await folha.getByLabel(/Custo previsto em/).fill(item.custo ?? '')
  if (item.erro) {
    await acionarBotao(folha.getByRole('button', { name: 'Adicionar ao roteiro' }))
    await expect(folha.getByRole('alert')).toHaveText(item.erro)
    await acionarBotao(folha.getByRole('button', { name: 'Cancelar' }))
    await responder(page, 'Descartar')
  } else await enviarFolha(page, 'Adicionar ao roteiro')
}

test('Viagens: datas, locais, roteiro por dia e orçamento numa viagem só (LIFE-39)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('viagens'))
  await page.goto('/viagens')
  await expect(page.getByText('Nenhuma viagem planejada.')).toBeVisible()

  await expect(page.locator('main form')).toHaveCount(0)
  const editor = await abrirFormulario(page, 'Nova viagem')
  await editor.getByLabel('Nome da viagem').fill('Fim de ano no Porto')
  await editor.getByLabel('Destino (opcional)').fill('Porto, Portugal')
  await editor.getByLabel('Ida').fill(todayLisbon(5))
  await editor.getByLabel(/^Volta/).fill(todayLisbon(4))
  await editor.getByLabel(/^Orçamento em EUR/).fill('100')
  await acionarBotao(editor.getByRole('button', { name: 'Criar viagem' }))
  await expect(editor.getByRole('alert')).toHaveText('A volta não pode ser antes da ida')
  await editor.getByLabel(/^Volta/).fill(todayLisbon(7))
  await enviarFolha(page, 'Criar viagem')
  await expect(aviso(page)).toContainText('Viagem criada.')
  await expect(lista(page)).toContainText('Porto, Portugal')
  await expect(lista(page)).toContainText('começa em 5 dias')

  await page.getByRole('button', { name: 'Roteiro de Fim de ano no Porto' }).click()
  await planejar(page, {
    oque: 'Jantar',
    hora: '20:00',
    erro: 'Para usar o horário, informe o dia',
  })
  await planejar(page, { oque: 'Jantar', dia: todayLisbon(6), hora: '20:00', custo: '35,50' })
  await planejar(page, {
    oque: 'Visita ao mercado',
    dia: todayLisbon(6),
    hora: '10:00',
    local: 'Mercado do Bolhão',
    custo: '50',
  })
  const segundoDia = page.getByRole('list', { name: /^Dia 2: / })
  await expect(segundoDia.getByRole('listitem')).toHaveText([
    /10:00.*Visita ao mercado.*Mercado do Bolhão.*50,00/s,
    /20:00.*Jantar.*35,50/s,
  ])
  await expect(lista(page).getByText(/^Perto do limite: restam .*14,50/)).toBeVisible()

  await planejar(page, { oque: 'Comprar bilhetes', custo: '20' })
  await expect(
    page.getByRole('list', { name: 'Sem dia definido' }).getByText('Comprar bilhetes'),
  ).toBeVisible()
  await expect(lista(page).getByText(/^Passou .*5,50 do limite/)).toBeVisible()
  await semViolacoes(page)
  if (process.env.CAPTURA)
    await page.screenshot({
      path: `${process.env.CAPTURA}/l39-${test.info().project.name}.png`,
      fullPage: true,
    })

  await page.getByRole('button', { name: 'Excluir: Comprar bilhetes' }).click()
  await expect(lista(page).getByText(/^Perto do limite/)).toBeVisible()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(lista(page).getByText(/^Passou/)).toBeVisible()

  const item = await abrirFormulario(page, 'Editar: Jantar', 'Editar item do roteiro')
  await item.getByLabel(/Custo previsto em/).fill('10')
  await enviarFolha(page, 'Salvar item')
  await expect(lista(page).getByText(/^Perto do limite: restam .*20,00/)).toBeVisible()

  // Mudar as datas não apaga nada: o que ficou de fora é avisado.
  const edicao = await abrirFormulario(page, 'Editar viagem Fim de ano no Porto', 'Editar viagem')
  await expect(edicao.getByLabel('Moeda dos custos')).toBeDisabled()
  await edicao.getByLabel(/^Volta/).fill(todayLisbon(5))
  await enviarFolha(page, 'Salvar viagem')
  await expect(page.getByRole('list', { name: /fora das datas da viagem$/ })).toContainText(
    'Jantar',
  )

  await page.reload()
  await acaoDe(page, 'Fim de ano no Porto', 'Enviar para a lixeira')
  await expect(page.getByText('Nenhuma viagem planejada.')).toBeVisible()
  await page.getByRole('button', { name: 'Lixeira', exact: true }).click()
  await page.getByRole('button', { name: /^Restaurar viagem/ }).click()
  await page.getByRole('button', { name: 'Próximas' }).click()
  await page.getByRole('button', { name: 'Roteiro de Fim de ano no Porto' }).click()
  await expect(lista(page)).toContainText('Mercado do Bolhão')
})
