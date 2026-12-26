import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  abrirFormulario,
  enviarFolha,
  acionarBotao,
  responder,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

const semViolacoes = async (page: Page, tela: string) => {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(resultado.violations, tela).toEqual([])
}

async function criarMapa(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('mapas'))
  await page.goto('/mapas-mentais')
  const folha = await abrirFormulario(page, 'Novo mapa')
  await folha.getByLabel('Nome do novo mapa').fill('Reforma')
  await enviarFolha(page, 'Criar mapa')
  await expect(page.getByRole('heading', { level: 2, name: 'Reforma' })).toBeVisible()
}

async function novaIdeia(page: Page, texto: string): Promise<void> {
  await page.getByLabel('Nova ideia', { exact: true }).fill(texto)
  await page.getByLabel('Nova ideia', { exact: true }).press('Enter')
}

const desenho = (page: Page) => page.getByRole('group', { name: 'Desenho do mapa' })
const ideia = (page: Page, texto: string) =>
  desenho(page).getByRole('button', { name: texto, exact: true })
const linhas = (page: Page) => desenho(page).locator('.vue-flow__edge-path')
const faixa = (page: Page) => page.getByRole('complementary', { name: 'Conexão e envio' })
const salvo = (page: Page) => expect(page.getByText('Tudo salvo.')).toBeVisible()

test('Mapas: cria, liga, move, edita e desfaz ideias no desenho (LIFE-40)', async ({ page }) => {
  await criarMapa(page)
  await expect(page.getByText('Mapa vazio.')).toBeVisible()
  await novaIdeia(page, 'Cozinha')
  await novaIdeia(page, 'Orçamento')
  await expect(ideia(page, 'Orçamento')).toBeVisible()
  await expect(linhas(page)).toHaveCount(0)

  // Liga puxando do ponto direito de uma até o esquerdo da outra.
  await page.getByRole('button', { name: 'Ver tudo' }).click()
  await desenho(page).scrollIntoViewIfNeeded()
  const nos = desenho(page).locator('.vue-flow__node')
  const de = (await nos.nth(0).locator('.vue-flow__handle.source').boundingBox())!
  const para = (await nos.nth(1).locator('.vue-flow__handle.target').boundingBox())!
  await page.mouse.move(de.x + de.width / 2, de.y + de.height / 2)
  await page.mouse.down()
  await page.mouse.move(para.x + 20, para.y - 5, { steps: 5 })
  await page.mouse.move(para.x + para.width / 2, para.y + para.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(linhas(page)).toHaveCount(1)

  // Move arrastando e desfaz: a ideia volta ao lugar.
  const antes = (await ideia(page, 'Orçamento').boundingBox())!
  await page.mouse.move(antes.x + antes.width / 2, antes.y + antes.height / 2)
  await page.mouse.down()
  await page.mouse.move(antes.x + antes.width / 2 + 60, antes.y + antes.height / 2 + 40, {
    steps: 6,
  })
  await page.mouse.up()
  const posicao = async () => Math.round((await ideia(page, 'Orçamento').boundingBox())!.x)
  await expect.poll(posicao).toBeGreaterThan(Math.round(antes.x) + 30)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(posicao).toBe(Math.round(antes.x))

  await ideia(page, 'Cozinha').click()
  const painel = page.getByRole('group', { name: /^Editar ideia/ })
  await painel.getByLabel('Texto da ideia').fill('Cozinha nova')
  await painel.getByLabel('Texto da ideia').press('Enter')
  await expect(ideia(page, 'Cozinha nova')).toBeVisible()
  await painel.getByLabel('Nova ideia ligada a esta').fill('Azulejos')
  await painel.getByLabel('Nova ideia ligada a esta').press('Enter')
  await expect(linhas(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Ver tudo' }).click()
  await semViolacoes(page, 'desenho')
  if (process.env.CAPTURA)
    await page.screenshot({
      path: `${process.env.CAPTURA}/l40-${test.info().project.name}.png`,
      fullPage: true,
    })

  // Excluir leva as ligações junto; desfazer traz tudo de volta, e o teclado também serve.
  await painel.getByRole('button', { name: /^Excluir ideia/ }).click()
  await expect(linhas(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(linhas(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Refazer' }).focus()
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(linhas(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(linhas(page)).toHaveCount(2)

  await salvo(page)
  await page.reload()
  await expect(ideia(page, 'Cozinha nova')).toBeVisible()
  await expect(linhas(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
})

test('Mapas: a lista faz tudo só com o teclado, e a lixeira devolve o mapa (LIFE-40)', async ({
  page,
}) => {
  await criarMapa(page)
  await novaIdeia(page, 'Jardim')
  await novaIdeia(page, 'Plantas')
  await acionarBotao(page.getByRole('button', { name: 'Lista', exact: true }))
  const lista = page.getByRole('list', { name: 'Ideias' })
  const linha = (texto: string) =>
    lista.locator(':scope > li').filter({ has: page.getByText(texto, { exact: true }) })
  await expect(lista.getByText('Sem ligações')).toHaveCount(2)

  await acionarBotao(page.getByRole('button', { name: 'Editar: Jardim' }))
  const painel = page.getByRole('group', { name: /^Editar ideia/ })
  await painel.getByLabel('Ligar a outra ideia').selectOption({ label: 'Plantas' })
  await acionarBotao(painel.getByRole('button', { name: 'Ligar', exact: true }))
  await expect(lista.getByText('Ligada a: Plantas')).toBeVisible()
  await expect(lista.getByText('Ligada a: Jardim')).toBeVisible()
  await semViolacoes(page, 'lista')
  await acionarBotao(painel.getByRole('button', { name: 'Desligar de Plantas' }))
  await expect(lista.getByText('Sem ligações')).toHaveCount(2)
  await acionarBotao(page.getByRole('button', { name: 'Desfazer' }))
  await expect(lista.getByText('Ligada a: Plantas')).toBeVisible()
  await acionarBotao(painel.getByRole('button', { name: /^Excluir ideia/ }))
  await expect(linha('Plantas')).toHaveCount(1)
  await expect(lista.locator(':scope > li')).toHaveCount(1)

  // Sair logo depois de mudar não perde a mudança.
  await novaIdeia(page, 'Horta')
  await acionarBotao(page.getByRole('button', { name: 'Voltar aos mapas' }))
  const mapas = page.getByRole('list', { name: 'Mapas' })
  await expect(mapas).toContainText('2 ideias')

  await acionarBotao(page.getByRole('button', { name: 'Mover mapa para a lixeira: Reforma' }))
  await expect(page.getByText('Nenhum mapa ainda.')).toBeVisible()
  await acionarBotao(page.getByRole('button', { name: 'Lixeira', exact: true }))
  await acionarBotao(page.getByRole('button', { name: 'Restaurar mapa Reforma' }))
  await acionarBotao(page.getByRole('button', { name: 'Lixeira', exact: true }))
  await acionarBotao(page.getByRole('button', { name: 'Abrir mapa Reforma' }))
  await expect(ideia(page, 'Horta')).toBeVisible()
})

test('Mapas: sair sem conseguir gravar pede confirmação (LIFE-40)', async ({ page, context }) => {
  await criarMapa(page)
  await novaIdeia(page, 'Primeira')
  await salvo(page)
  await context.setOffline(true)
  await novaIdeia(page, 'Segunda')
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible({
    timeout: 30_000,
  })
  await acionarBotao(page.getByRole('button', { name: 'Voltar aos mapas' }))
  await responder(page, 'Cancelar')
  await expect(ideia(page, 'Segunda')).toBeVisible()
  await context.setOffline(false)
  await expect(faixa(page)).toHaveCount(0, { timeout: 20_000 })
  await acionarBotao(page.getByRole('button', { name: 'Tentar de novo' }))
  await salvo(page)
})
