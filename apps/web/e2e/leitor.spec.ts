import { expect, test, type Page } from '@playwright/test'
import {
  abrirFormulario,
  acionarBotao,
  convidar,
  criarEspaco,
  criarProjeto,
  enviarFolha,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

/** Em espaço compartilhado, o leitor vê as listas sem os botões de criar e editar (LIFE-103). */
test('leitor vê as listas do espaço, sem criar nem editar', async ({ page, browser }) => {
  test.setTimeout(120_000)
  await signUpAndEnter(page, uniqueEmail('dona'))
  await criarEspaco(page, 'Família')

  await page.goto('/projetos')
  await criarProjeto(page, 'Horta')
  await page.goto('/caixa-de-entrada')
  await page.locator('#captura-texto').fill('Comprar terra')
  await acionarBotao(page.getByRole('button', { name: 'Capturar', exact: true }))
  // O texto entra na lista antes de o servidor confirmar: sair aí perderia a captura.
  await expect(page.getByRole('status')).toHaveText(/Capturado/)
  await page.goto('/viagens')
  let folha = await abrirFormulario(page, 'Nova viagem')
  await folha.getByLabel('Nome da viagem').fill('Porto')
  await folha.getByLabel('Ida').fill(todayLisbon(5))
  await enviarFolha(page, 'Criar viagem')
  await page.goto('/folgas')
  folha = await abrirFormulario(page, 'Registrar período')
  await folha.getByLabel('Seu nome neste espaço').fill('Ana')
  await folha.getByLabel('Primeiro dia').fill(todayLisbon())
  await enviarFolha(page, 'Registrar')
  await page.goto('/mapas-mentais')
  folha = await abrirFormulario(page, 'Novo mapa')
  await folha.getByLabel('Nome do novo mapa').fill('Reforma')
  await enviarFolha(page, 'Criar mapa')
  await expect(page).toHaveURL(/mapa=/)

  const leitor: Page = await (await browser.newContext()).newPage()
  await convidar(page, leitor, 'viewer')
  for (const [rota, registro] of [
    ['/projetos', 'Horta'],
    ['/caixa-de-entrada', 'Comprar terra'],
    ['/viagens', 'Porto'],
    ['/folgas', 'De folga: Ana'],
    ['/mapas-mentais', 'Reforma'],
  ] as const) {
    await leitor.goto(rota)
    const tela = leitor.getByRole('main')
    await expect(tela.getByText(registro).first(), rota).toBeVisible({ timeout: 15_000 })
    await expect(tela.getByText(/é de leitor|Você lê este espaço/), rota).toBeVisible()
    await expect(tela.locator('form'), rota).toHaveCount(0)
    await expect(
      tela.getByRole('button', {
        name: /^(Nov[oa]\b|Registrar|Editar|Enviar|Mais ações|Apagar|Excluir|Mover)/,
      }),
      rota,
    ).toHaveCount(0)
  }
})
