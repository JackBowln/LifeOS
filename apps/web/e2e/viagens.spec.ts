import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

const semViolacoes = async (page: Page) => {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(resultado.violations).toEqual([])
}

const lista = (page: Page) => page.getByRole('list', { name: 'Viagens', exact: true })

async function planejar(
  page: Page,
  item: { oque: string; dia?: string; hora?: string; local?: string; custo?: string },
): Promise<void> {
  const form = page.getByRole('form', { name: /^Item do roteiro de/ })
  await form.getByLabel('O que está planejado').fill(item.oque)
  await form.getByLabel('Dia (opcional)').fill(item.dia ?? '')
  await form.getByLabel('Hora (opcional)').fill(item.hora ?? '')
  await form.getByLabel('Local (opcional)').fill(item.local ?? '')
  await form.getByLabel(/Custo previsto em/).fill(item.custo ?? '')
  await acionarBotao(form.getByRole('button', { name: 'Adicionar ao roteiro' }))
}

test('Viagens: datas, locais, roteiro por dia e orçamento numa viagem só (LIFE-39)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('viagens'))
  await page.goto('/viagens')
  await expect(page.getByText('Nenhuma viagem planejada.')).toBeVisible()

  const editor = page.getByRole('region', { name: /^(Nova|Editar) viagem$/ })
  await editor.getByLabel('Nome da viagem').fill('Fim de ano no Porto')
  await editor.getByLabel('Destino (opcional)').fill('Porto, Portugal')
  await editor.getByLabel('Ida').fill(todayLisbon(5))
  await editor.getByLabel(/^Volta/).fill(todayLisbon(4))
  await editor.getByLabel(/^Orçamento em EUR/).fill('100')
  await acionarBotao(editor.getByRole('button', { name: 'Criar viagem' }))
  await expect(editor.getByRole('alert')).toHaveText('A volta não pode ser antes da ida')
  await editor.getByLabel(/^Volta/).fill(todayLisbon(7))
  await acionarBotao(editor.getByRole('button', { name: 'Criar viagem' }))
  await expect(editor.getByRole('status')).toContainText('Viagem criada.')
  await expect(lista(page)).toContainText('Porto, Portugal')
  await expect(lista(page)).toContainText('começa em 5 dias')

  await page.getByRole('button', { name: 'Roteiro de Fim de ano no Porto' }).click()
  await planejar(page, { oque: 'Jantar', hora: '20:00' })
  await expect(lista(page).getByRole('alert')).toHaveText('Para usar o horário, informe o dia')
  await planejar(page, { oque: 'Jantar', dia: todayLisbon(6), hora: '20:00', custo: '35,50' })
  await expect(page.getByLabel('O que está planejado')).toHaveValue('')
  await planejar(page, {
    oque: 'Visita ao mercado',
    dia: todayLisbon(6),
    hora: '10:00',
    local: 'Mercado do Bolhão',
    custo: '50',
  })
  await expect(page.getByLabel('O que está planejado')).toHaveValue('')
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

  await page.getByRole('button', { name: 'Editar: Jantar' }).click()
  await page.getByLabel(/Custo previsto em/).fill('10')
  await acionarBotao(page.getByRole('button', { name: 'Salvar item' }))
  await expect(lista(page).getByText(/^Perto do limite: restam .*20,00/)).toBeVisible()

  // Mudar as datas não apaga nada: o que ficou de fora é avisado.
  await page.getByRole('button', { name: 'Editar viagem Fim de ano no Porto' }).click()
  await expect(editor.getByLabel('Moeda dos custos')).toBeDisabled()
  await editor.getByLabel(/^Volta/).fill(todayLisbon(5))
  await acionarBotao(editor.getByRole('button', { name: 'Salvar viagem' }))
  await expect(page.getByRole('list', { name: /fora das datas da viagem$/ })).toContainText(
    'Jantar',
  )

  await page.reload()
  await page.getByRole('button', { name: /^Mover viagem para a lixeira/ }).click()
  await expect(page.getByText('Nenhuma viagem planejada.')).toBeVisible()
  await page.getByRole('button', { name: 'Lixeira', exact: true }).click()
  await page.getByRole('button', { name: /^Restaurar viagem/ }).click()
  await page.getByRole('button', { name: 'Próximas' }).click()
  await page.getByRole('button', { name: 'Roteiro de Fim de ano no Porto' }).click()
  await expect(lista(page)).toContainText('Mercado do Bolhão')
})
