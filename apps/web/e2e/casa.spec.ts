import { join } from 'node:path'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  TEST_PASSWORD,
  criarEspaco,
  enviarConvite,
  abrirAbaDaCasa,
  abrirColecao,
  abrirFoto,
  abrirNovaCompra,
  acionarBotao,
  confirmEmail,
  criarColecao,
  enviarFolha,
  fecharFolha,
  irParaEtapa,
  registrarCompra,
  responder,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
  dataBr,
  todayLisbon,
} from './fixtures'

/** Dois cliques no mesmo instante, antes de a tela conseguir desabilitar o botão. */
async function cliqueDuplo(botao: Locator): Promise<void> {
  await botao.evaluate((el: HTMLButtonElement) => {
    el.click()
    el.click()
  })
}

/** O servidor grava, mas a primeira resposta se perde no caminho. Devolve o total de envios. */
async function perderPrimeiraResposta(page: Page, funcao: string): Promise<() => number> {
  let envios = 0
  await page.route(`**/${funcao}`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    envios += 1
    if (envios > 1) return route.continue()
    const resposta = await route.fetch()
    expect(resposta.ok()).toBe(true)
    await route.abort('connectionreset')
  })
  return () => envios
}

/** A tela só aceita escrita depois que o espaço ativo carrega: espera o título e depois o aviso sumir. */
async function abrirCasa(page: Page): Promise<void> {
  await page.goto('/casa')
  await expect(page.getByRole('heading', { name: 'Casa', level: 1 })).toBeVisible()
  await expect(page.getByText('Carregando a Casa…')).toBeHidden()
}

async function adicionarPessoas(page: Page, nomes: string[]): Promise<void> {
  await abrirAbaDaCasa(page, 'Pessoas')
  for (const nome of nomes) {
    await page.locator('#casa-nova-pessoa').fill(nome)
    await acionarBotao(page.getByRole('button', { name: 'Adicionar pessoa' }))
    await expect(page.getByText(`${nome} foi adicionada.`)).toBeVisible()
  }
}

async function preencherCompra(page: Page, descricao: string): Promise<void> {
  await page.locator('#casa-compra-descricao').fill(descricao)
  await page.locator('#casa-item-0-nome').fill('Cesta')
  await page.locator('#casa-item-0-preco').fill('10,00')
}

/** A gravação terminou: a compra fecha e a tela volta às compras registradas. */
async function compraSalva(page: Page): Promise<void> {
  await expect(page.getByText(/Compra (registrada|atualizada)\./)).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('#casa-compra-descricao')).toHaveCount(0)
}

async function abrirHistorico(page: Page): Promise<Locator> {
  await abrirAbaDaCasa(page, 'Compras')
  return page.getByRole('region', { name: 'Compras registradas' })
}

test.describe('Casa: pessoas, lista e divisão', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('casa'))
    await abrirCasa(page)
  })

  test('compra de 10,00 dividida igualmente gera saldos e um acerto que zera a dívida', async ({
    page,
  }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno', 'Carla'])
    await abrirNovaCompra(page)
    await page.locator('#casa-compra-descricao').fill('Mercado')
    await page.locator('#casa-item-0-nome').fill('Cesta')
    await page.locator('#casa-item-0-preco').fill('10,00')
    await registrarCompra(page)
    await expect(page.getByText('Compra registrada.')).toBeVisible()

    // 1000 centavos entre três: Ana (primeira da lista) leva o centavo extra.
    await abrirAbaDaCasa(page, 'Acertos')
    const saldos = page.getByRole('region', { name: 'Saldos e acertos' })
    await expect(saldos.getByText('a receber', { exact: false }).first()).toContainText('6,66')
    await expect(saldos.getByText(/a pagar .*3,33/).first()).toBeVisible()
    await expect(saldos.getByText(/Bruno paga .*3,33 a Ana/)).toBeVisible()
    await expect(saldos.getByText(/Carla paga .*3,33 a Ana/)).toBeVisible()

    await acionarBotao(page.getByRole('button', { name: /Registrar acerto: Bruno paga .*3,33/ }))
    await expect(page.getByText(/Acerto de .*3,33.* registrado\./)).toBeVisible()
    await expect(saldos.getByText(/Carla paga .*3,33 a Ana/)).toBeVisible()
    await expect(saldos.getByText('em dia').first()).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /casa').toEqual([])
  })

  test('lista de compras: marcar como comprado e remover', async ({ page }) => {
    await abrirAbaDaCasa(page, 'Resumo')
    await page.locator('#casa-item-nome').fill('Arroz')
    await page.locator('#casa-item-qtd').fill('2 kg')
    await acionarBotao(page.getByRole('button', { name: 'Adicionar à lista' }))
    const arroz = page.getByRole('checkbox', { name: /Arroz/ })
    await arroz.check()
    await expect(page.getByText('1 de 1 comprados')).toBeVisible()

    await acionarBotao(page.getByRole('button', { name: 'Remover Arroz da lista' }))
    await expect(page.getByText('A lista está vazia.')).toBeVisible()
  })
  test('leitura de recibo só fica liberada com foto e autorização', async ({ page }) => {
    await adicionarPessoas(page, ['Ana'])
    await abrirNovaCompra(page)
    const ler = page.getByRole('button', { name: 'Ler recibo' })
    await expect(ler).toBeDisabled()

    await page
      .locator('#casa-recibo-arquivo')
      .setInputFiles({ name: 'recibo.png', mimeType: 'image/png', buffer: Buffer.from('x') })
    await expect(ler).toBeDisabled()

    await page.getByLabel('Autorizo enviar esta foto para leitura').check()
    await expect(ler).toBeEnabled()
  })
  test('compra: clique duplo e resposta perdida não duplicam (LIFE-75)', async ({ page }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    const registrar = page.getByRole('button', { name: 'Registrar compra' })

    await preencherCompra(page, 'Clique duplo')
    await irParaEtapa(page, 'Revisão')
    await cliqueDuplo(registrar)
    await compraSalva(page)

    const envios = await perderPrimeiraResposta(page, 'saveCasaPurchase')
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Resposta perdida')
    await registrarCompra(page)
    await expect(page.getByRole('alert')).toBeVisible()
    await acionarBotao(registrar)
    await compraSalva(page)
    expect(envios()).toBe(2)

    // Compra igual e intencional, feita depois da confirmação, continua valendo.
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Resposta perdida')
    await registrarCompra(page)
    await compraSalva(page)

    const historico = await abrirHistorico(page)
    await expect(historico.getByText(/Resposta perdida/)).toHaveCount(2)
    await expect(historico.getByText(/Clique duplo/)).toHaveCount(1)
  })

  test('compra alterada após resposta perdida avisa em vez de descartar (LIFE-75)', async ({
    page,
  }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    await perderPrimeiraResposta(page, 'saveCasaPurchase')
    await preencherCompra(page, 'Mercado')
    await registrarCompra(page)
    await expect(page.getByRole('alert')).toBeVisible()

    await irParaEtapa(page, 'Itens')
    await page.locator('#casa-compra-descricao').fill('Farmácia')
    await registrarCompra(page)
    await expect(page.getByRole('alert')).toContainText('já foi registrada')
    await irParaEtapa(page, 'Itens')
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('Farmácia')

    await registrarCompra(page)
    await compraSalva(page)
    const historico = await abrirHistorico(page)
    await expect(historico.getByText(/Farmácia/)).toHaveCount(1)
    await expect(historico.getByText(/Mercado/)).toHaveCount(1)
  })

  test('acerto: clique duplo não duplica e acerto igual depois é aceito (LIFE-75)', async ({
    page,
  }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    const acerto = page.getByRole('button', { name: /Registrar acerto: Bruno paga .*5,00/ })
    for (const vez of [1, 2]) {
      await abrirNovaCompra(page)
      await preencherCompra(page, `Compra ${vez}`)
      await registrarCompra(page)
      await compraSalva(page)
      await abrirAbaDaCasa(page, 'Acertos')
      await cliqueDuplo(acerto)
      await expect(page.getByText('em dia')).toHaveCount(2)
      const feitos = page.getByRole('region', { name: 'Acertos registrados' })
      await expect(feitos.getByText(/acerto: Bruno pagou a Ana/)).toHaveCount(vez)
      await expect(
        feitos.getByText(`${dataBr(todayLisbon())} · acerto: Bruno pagou a Ana`),
      ).toHaveCount(vez)
    }
  })

  test('acerto: tentar de novo após resposta perdida não duplica (LIFE-75)', async ({ page }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Mercado')
    await registrarCompra(page)
    await compraSalva(page)
    await abrirAbaDaCasa(page, 'Acertos')

    // Os dois pedidos ficam sem resposta e não chegam ao servidor: a sugestão continua na tela.
    const ids: string[] = []
    await page.route('**/saveCasaSettlement', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      ids.push(
        (route.request().postDataJSON() as { data: { settlementId: string } }).data.settlementId,
      )
      await route.abort('connectionreset')
    })
    const acerto = page.getByRole('button', { name: /Registrar acerto: Bruno paga .*5,00/ })
    for (const vez of [1, 2]) {
      await acionarBotao(acerto)
      await expect.poll(() => ids.length).toBe(vez)
      await expect(acerto).toBeEnabled()
    }
    // Mesmo identificador: o servidor reconhece a repetição e grava uma vez só.
    expect(new Set(ids).size).toBe(1)
  })

  test('casal e grupo: cadastro, divisão só entre os membros e edição (LIFE-12)', async ({
    page,
  }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno', 'Carla'])
    const grupos = page.getByRole('region', { name: 'Casais e grupos' })
    const adicionar = grupos.getByRole('button', { name: 'Adicionar casal ou grupo' })

    await grupos.getByLabel('Nome do casal ou grupo').fill('Ana e Bruno')
    await grupos.getByLabel('Ana', { exact: true }).check()
    await acionarBotao(adicionar)
    await expect(grupos.getByRole('alert')).toHaveText('Escolha pelo menos 2 pessoas.')
    await grupos.getByLabel('Bruno', { exact: true }).check()
    await acionarBotao(adicionar)
    await expect(grupos.getByText('Ana e Bruno: salvo.')).toBeVisible()
    await expect(grupos.getByText('Casal: Ana, Bruno')).toBeVisible()

    await grupos.getByLabel('Nome do casal ou grupo').fill('Térreo')
    await grupos.getByLabel('Tipo').selectOption('Grupo')
    await grupos.getByLabel('Carla', { exact: true }).check()
    await acionarBotao(adicionar)
    await expect(grupos.getByText('Térreo: salvo.')).toBeVisible()
    await expect(grupos.getByText('Grupo: Carla')).toBeVisible()
    await acionarBotao(grupos.getByRole('button', { name: 'Editar Térreo' }))
    await grupos.getByLabel('Bruno', { exact: true }).check()
    await acionarBotao(grupos.getByRole('button', { name: 'Salvar alterações' }))
    await expect(grupos.getByText('Térreo: salvo.')).toBeVisible()
    await expect(grupos.getByText('Grupo: Carla, Bruno')).toBeVisible()
    const acessibilidade = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(acessibilidade.violations, 'violações em Casais e grupos').toEqual([])

    await abrirNovaCompra(page)
    await preencherCompra(page, 'Jantar do casal')
    await page.locator('#casa-item-0-preco').fill('10,01')
    await irParaEtapa(page, 'Quem pagou')
    await page.getByLabel('Quem pagou', { exact: true }).selectOption('Carla')
    await irParaEtapa(page, 'Divisão')
    const divisao = page.getByRole('group', { name: 'Quem divide' })
    await divisao.getByLabel('Dividir entre').selectOption('Ana e Bruno')
    await expect(divisao.getByLabel('Ana', { exact: true })).toBeChecked()
    await expect(divisao.getByLabel('Bruno', { exact: true })).toBeChecked()
    await expect(divisao.getByLabel('Carla', { exact: true })).not.toBeChecked()
    await registrarCompra(page)
    await expect(page.getByText('Compra registrada.')).toBeVisible()

    // 10,01 entre os dois: 5,01 + 5,00. Carla pagou e não divide.
    await abrirAbaDaCasa(page, 'Acertos')
    const saldos = page.getByRole('region', { name: 'Saldos e acertos' })
    await expect(saldos.getByText(/a receber .*10,01/)).toBeVisible()
    await expect(saldos.getByText(/Ana paga .*5,01 a Carla/)).toBeVisible()
    await expect(saldos.getByText(/Bruno paga .*5,00 a Carla/)).toBeVisible()
    const historico = await abrirHistorico(page)
    await expect(historico.getByText(/dividido por Ana e Bruno/)).toBeVisible()

    // Marcar uma pessoa à mão desfaz a escolha do grupo; grupo desativado sai das opções.
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Rascunho')
    await irParaEtapa(page, 'Divisão')
    await divisao.getByLabel('Dividir entre').selectOption('Térreo')
    await divisao.getByLabel('Ana', { exact: true }).check()
    await expect(divisao.getByLabel('Dividir entre')).toHaveValue('')
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await responder(page, 'Descartar')
    await abrirAbaDaCasa(page, 'Pessoas')
    await acionarBotao(grupos.getByRole('button', { name: 'Desativar Térreo' }))
    await expect(grupos.getByRole('button', { name: 'Reativar Térreo' })).toBeVisible()
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Rascunho')
    await irParaEtapa(page, 'Divisão')
    await expect(divisao.getByLabel('Dividir entre')).toBeVisible()
    await expect(divisao.getByRole('option', { name: 'Térreo' })).toHaveCount(0)
  })

  test('divisão item por item, com devolução, prévia e explicação (LIFE-13)', async ({ page }) => {
    await abrirCasa(page)
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    await page.locator('#casa-compra-descricao').fill('Feira')
    await page.locator('#casa-item-0-nome').fill('Queijo')
    await page.locator('#casa-item-0-preco').fill('10,00')
    await acionarBotao(page.getByRole('button', { name: 'Adicionar item' }))
    await page.locator('#casa-item-1-nome').fill('Vinho')
    await page.locator('#casa-item-1-preco').fill('4,00')
    await page.getByRole('checkbox', { name: 'Item 2 é devolução' }).check()

    await irParaEtapa(page, 'Divisão')
    await page.locator('#casa-metodo').selectOption('Item por item')
    await page.locator('#casa-item-0-metodo').selectOption('Por peso')
    const queijo = page.getByRole('group', { name: 'Queijo' })
    const previa = page.getByRole('region', { name: 'Quanto fica para cada um' })
    // Sem os pesos a conta não fecha: nada de prévia.
    await expect(previa).toHaveCount(0)
    await acionarBotao(page.getByRole('button', { name: 'Continuar' }))
    await expect(page.getByRole('alert')).toHaveText(/A divisão não fecha/)
    await queijo.getByLabel('Peso de Ana').fill('0,3')
    await queijo.getByLabel('Peso de Bruno').fill('0,1')
    await page
      .getByRole('group', { name: 'Vinho' })
      .getByRole('checkbox', { name: 'Ana' })
      .uncheck()
    await expect(previa).toContainText(/Queijo: peso 0[,.]3 de 0[,.]4 em .*10[,.]00 = .*7[,.]50/)
    await expect(previa).toContainText(/Vinho: -.*4[,.]00 ÷ 1 = -.*4[,.]00/)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
    await registrarCompra(page)
    await expect(page.getByText('Compra registrada.')).toBeVisible()

    const historico = await abrirHistorico(page)
    await historico.getByLabel('Como foi dividida: Feira').click()
    await expect(historico.getByText(/Queijo: peso 0[,.]1 de 0[,.]4/)).toBeVisible()
    // Bruno: 2,50 do queijo menos 4,00 devolvidos.
    await abrirAbaDaCasa(page, 'Acertos')
    await expect(page.getByText(/Ana paga .*1[,.]50 a Bruno/)).toBeVisible()
  })

  test('editar compra: recalcula, recusa a aba desatualizada e aceita acerto parcial (LIFE-13)', async ({
    page,
    context,
  }) => {
    await abrirCasa(page)
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Mercado')
    await registrarCompra(page)
    await expect(page.getByText('Compra registrada.')).toBeVisible()

    // Bruno sai da casa: a compra antiga continua dele e pode ser corrigida.
    await abrirAbaDaCasa(page, 'Pessoas')
    await acionarBotao(page.getByRole('button', { name: 'Desativar Bruno' }))
    await expect(page.getByText('Bruno foi desativada.')).toBeVisible()

    const outra = await context.newPage()
    await outra.emulateMedia({ reducedMotion: 'reduce' })
    await abrirCasa(outra)
    for (const aba of [page, outra]) {
      const historico = await abrirHistorico(aba)
      await acionarBotao(historico.getByRole('button', { name: 'Editar Mercado' }))
      await expect(aba.getByRole('heading', { name: 'Editar compra: Mercado' })).toBeVisible()
      await irParaEtapa(aba, 'Divisão')
      await expect(aba.getByRole('checkbox', { name: 'Bruno' })).toBeChecked()
      await irParaEtapa(aba, 'Itens')
    }
    await page.locator('#casa-item-0-preco').fill('12,00')
    await irParaEtapa(page, 'Revisão')
    await acionarBotao(page.getByRole('button', { name: 'Salvar mudanças' }))
    await expect(page.getByText('Compra atualizada.')).toBeVisible()
    await outra.locator('#casa-item-0-preco').fill('99,00')
    await irParaEtapa(outra, 'Revisão')
    await acionarBotao(outra.getByRole('button', { name: 'Salvar mudanças' }))
    await expect(outra.getByRole('alert')).toContainText('foi alterada depois que você a abriu')
    await outra.getByRole('button', { name: 'Cancelar edição' }).click()
    await responder(outra, 'Descartar')
    await expect(outra.getByRole('region', { name: 'Compras registradas' })).toContainText(
      /12[,.]00/,
    )
    await outra.close()

    await abrirAbaDaCasa(page, 'Acertos')
    const saldos = page.getByRole('region', { name: 'Saldos e acertos' })
    const parcial = saldos.getByLabel('Pagar só uma parte: valor de Bruno a Ana')
    await parcial.fill('7,00')
    await acionarBotao(saldos.getByRole('button', { name: /Registrar acerto: Bruno/ }))
    await expect(page.getByText(/Informe um valor de até .*6[,.]00/)).toBeVisible()
    await parcial.fill('2,00')
    await acionarBotao(saldos.getByRole('button', { name: /Registrar acerto: Bruno/ }))
    await expect(page.getByText(/Acerto de .*2[,.]00 registrado/)).toBeVisible()
    await expect(saldos.getByText(/Bruno paga .*4[,.]00 a Ana/)).toBeVisible()
    await expect(parcial).toHaveValue('')
  })

  test('vários pagadores, taxas, quantidade decimal e exclusão (LIFE-81)', async ({ page }) => {
    await abrirCasa(page)
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    await page.locator('#casa-compra-descricao').fill('Talho')
    await page.locator('#casa-item-0-nome').fill('Carne')
    await page.locator('#casa-item-0-preco').fill('20,00')
    await page.locator('#casa-item-0-qtd').fill('0,75')
    await page.getByLabel('Taxa de entrega').fill('2,50')
    await page.getByLabel('Desconto geral').fill('1,50')
    await irParaEtapa(page, 'Divisão')
    await expect(page.getByRole('region', { name: 'Quanto fica para cada um' })).toContainText(
      /Itens .*15[,.]00 \+ entrega .*2[,.]50 − desconto .*1[,.]50 = .*16[,.]00/,
    )
    await irParaEtapa(page, 'Quem pagou')
    await page.getByRole('checkbox', { name: 'Mais de uma pessoa pagou' }).check()
    await page.getByLabel('Pago por Ana').fill('10,00')
    await page.getByLabel('Pago por Bruno').fill('5,00')
    await acionarBotao(page.getByRole('button', { name: 'Continuar' }))
    await expect(page.getByRole('alert')).toContainText(/somam .*15[,.]00, e o total .*16[,.]00/)
    await page.getByLabel('Pago por Bruno').fill('6,00')
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
    await registrarCompra(page)
    await expect(page.getByText('Compra registrada.')).toBeVisible()

    // Cada um deve 8,00: Ana pagou 10,00 e Bruno, 6,00.
    await abrirAbaDaCasa(page, 'Acertos')
    await expect(page.getByText(/Bruno paga .*2[,.]00 a Ana/)).toBeVisible()

    // Editar traz tudo de volta.
    const historico = await abrirHistorico(page)
    await expect(historico.getByText(/pago por Ana \(.*10[,.]00\) e Bruno/)).toBeVisible()
    await acionarBotao(historico.getByRole('button', { name: 'Editar Talho' }))
    await expect(page.locator('#casa-item-0-qtd')).toHaveValue('0,75')
    await expect(page.getByLabel('Taxa de entrega')).toHaveValue('2,50')
    await irParaEtapa(page, 'Quem pagou')
    await expect(page.getByLabel('Pago por Bruno')).toHaveValue('6,00')
    await acionarBotao(page.getByRole('button', { name: 'Cancelar edição' }))

    await historico.getByRole('button', { name: 'Excluir Talho' }).click()
    await responder(page, 'Cancelar')
    await expect(historico.getByText(/Talho/)).toBeVisible()
    await historico.getByRole('button', { name: 'Excluir Talho' }).click()
    await responder(page, 'Excluir compra')
    await expect(page.getByText('Compra "Talho" excluída.')).toBeVisible()
    await expect(historico.getByText('Nada registrado ainda.')).toBeVisible()
    await page.reload()
    await abrirAbaDaCasa(page, 'Acertos')
    await expect(page.getByText('Nenhuma compra registrada ainda.')).toBeVisible()
  })

  test('relatórios: gastos por pessoa, casal e período, e orçamento com aviso (LIFE-16)', async ({
    page,
  }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno', 'Clara'])
    await page.getByLabel('Nome do casal ou grupo').fill('Casal AB')
    const casais = page.getByRole('region', { name: 'Casais e grupos' })
    await casais.getByRole('checkbox', { name: 'Ana' }).check()
    await casais.getByRole('checkbox', { name: 'Bruno' }).check()
    await acionarBotao(page.getByRole('button', { name: 'Adicionar casal ou grupo' }))
    await expect(page.getByRole('button', { name: 'Editar Casal AB' })).toBeVisible()
    // Depois de salvar, o formulário leva o foco ao nome: seguir antes disso perde a troca de aba.
    await expect(page.getByLabel('Nome do casal ou grupo')).toBeFocused()

    await abrirNovaCompra(page)
    await preencherCompra(page, 'Feira')
    await page.getByLabel('Categoria (opcional)').selectOption('Mercado')
    await irParaEtapa(page, 'Divisão')
    await page.getByLabel('Dividir entre').selectOption('Casal AB')
    await registrarCompra(page)
    await expect(page.getByText('Compra registrada.')).toBeVisible()
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Luz antiga')
    await page.locator('#casa-compra-data').fill('2024-03-10')
    await page.locator('#casa-item-0-preco').fill('30,00')
    await registrarCompra(page)
    await compraSalva(page)

    await abrirAbaDaCasa(page, 'Relatórios')
    const relatorio = page.getByRole('region', { name: 'Relatório de gastos' })
    const total = page.getByTestId('casa-relatorio-total')
    await expect(total).toHaveText(/10[,.]00/)
    const pessoas = relatorio.getByRole('table', { name: 'Por pessoa' })
    await expect(pessoas.getByRole('row', { name: /^Ana .*10[,.]00.*5[,.]00/ })).toBeVisible()
    await expect(pessoas.getByRole('row', { name: /^Bruno .*0[,.]00.*5[,.]00/ })).toBeVisible()
    await expect(pessoas.getByRole('row', { name: /^Clara/ })).toHaveCount(0)

    await relatorio.getByLabel('Período').selectOption('Todo o período')
    await expect(total).toHaveText(/40[,.]00/)
    await expect(relatorio.getByText('Sem categoria')).toBeVisible()
    await expect(
      relatorio
        .getByRole('table', { name: 'Por casal e grupo' })
        .getByRole('row', { name: /^Casal AB .*10[,.]00.*30[,.]00/ }),
    ).toBeVisible()
    await relatorio.getByLabel('Período').selectOption('2024-03')
    await expect(total).toHaveText(/30[,.]00/)
    await relatorio.getByLabel('Período').selectOption('Todo o período')

    const orcamentos = page.getByRole('region', { name: /Orçamentos de/ })
    const avisos = page.getByRole('list', { name: 'Avisos de orçamento' })
    const definir = async (valor: string) => {
      await orcamentos.getByLabel(/Limite por mês/).fill(valor)
      await acionarBotao(orcamentos.getByRole('button', { name: 'Salvar orçamento' }))
      await expect(orcamentos.getByText('Orçamento de Mercado salvo.')).toBeVisible()
    }
    await orcamentos.getByLabel(/Limite por mês/).fill('0')
    await acionarBotao(orcamentos.getByRole('button', { name: 'Salvar orçamento' }))
    await expect(orcamentos.getByRole('alert')).toContainText('Informe o limite por mês')
    await definir('20,00')
    await expect(orcamentos.getByText(/Restam .*10[,.]00/)).toBeVisible()
    await expect(avisos).toHaveCount(0)
    await definir('12,00')
    await expect(avisos).toContainText('Mercado: 83% do orçamento do mês já usado')
    await definir('8,00')
    await expect(orcamentos.getByText(/Passou .*2[,.]00 do limite/)).toBeVisible()
    await expect(avisos).toContainText(/Mercado: passou .*2[,.]00 do orçamento do mês/)
    const acessivel = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(acessivel.violations).toEqual([])

    // O aviso acompanha a Casa em qualquer aba e some com o orçamento.
    await abrirAbaDaCasa(page, 'Estoque')
    await expect(avisos).toBeVisible()
    await page.reload()
    await expect(avisos).toBeVisible()
    await abrirAbaDaCasa(page, 'Relatórios')
    await acionarBotao(orcamentos.getByRole('button', { name: 'Remover orçamento de Mercado' }))
    await expect(avisos).toHaveCount(0)
  })

  test('cardápio: salvar, sugerir para a lista sem duplicar, histórico e e-mail (LIFE-63)', async ({
    page,
  }) => {
    await abrirAbaDaCasa(page, 'Resumo')
    await page.locator('#casa-item-nome').fill('alho')
    await acionarBotao(page.getByRole('button', { name: 'Adicionar à lista' }))
    await expect(page.getByRole('listitem').filter({ hasText: 'alho' })).toBeVisible()

    await abrirAbaDaCasa(page, 'Cardápio')
    await expect(page.getByText('Nenhum cardápio salvo ainda.')).toBeVisible()
    await page.getByLabel('Prato de Segunda-feira').fill('Sopa de batata')
    await page.getByLabel('Observação de Segunda-feira').fill('dobrar a receita')
    await page.getByLabel('Ingredientes').fill('Batata: 2 kg\nAlho: 1 cabeça\nCebola')
    await page.getByLabel('Preparações que podem ser adiantadas').fill('Descascar as batatas')
    await acionarBotao(page.getByRole('button', { name: 'Salvar cardápio' }))
    await expect(page.getByText('Cardápio salvo.')).toBeVisible()

    // Nada entra na lista antes de confirmar, e o que já está lá não entra de novo.
    await acionarBotao(page.getByRole('button', { name: 'Escolher itens para a lista' }))
    const revisao = page.getByRole('region', { name: 'Itens para a lista de compras' })
    await expect(revisao.getByRole('checkbox', { name: /Alho/ })).toBeDisabled()
    await expect(revisao.getByRole('checkbox', { name: /Batata/ })).toBeChecked()
    await revisao.getByRole('checkbox', { name: /Cebola/ }).uncheck()
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
    await acionarBotao(revisao.getByRole('button', { name: 'Pôr na lista' }))
    await expect(page.getByText('1 item entrou na lista de compras.')).toBeVisible()
    await acionarBotao(page.getByRole('button', { name: 'Escolher itens para a lista' }))
    await expect(revisao.getByRole('checkbox', { name: /Batata/ })).toBeDisabled()
    await abrirAbaDaCasa(page, 'Resumo')
    const lista = page.getByRole('region', { name: 'Lista de compras' })
    await expect(lista.getByRole('listitem')).toHaveCount(2)
    await expect(lista.getByText('2 kg')).toBeVisible()

    // Editar, recarregar e voltar à semana pelo histórico.
    await abrirAbaDaCasa(page, 'Cardápio')
    await page.getByLabel('Prato de Terça-feira').fill('Massa')
    await acionarBotao(page.getByRole('button', { name: 'Salvar cardápio' }))
    await expect(page.getByText('Cardápio salvo.')).toBeVisible()
    await page.reload()
    await abrirAbaDaCasa(page, 'Cardápio')
    await expect(page.getByLabel('Prato de Terça-feira')).toHaveValue('Massa')
    await acionarBotao(page.getByRole('button', { name: 'Próxima semana' }))
    await expect(page.getByLabel('Prato de Terça-feira')).toHaveValue('')
    const historico = page.getByRole('region', { name: 'Cardápios salvos' })
    await expect(historico.getByText('2 pratos')).toBeVisible()
    await acionarBotao(historico.getByRole('button', { name: /Abrir a semana/ }))
    await expect(page.getByLabel('Prato de Segunda-feira')).toHaveValue('Sopa de batata')

    // O e-mail só sai depois de confirmar. O emulador não tem a chave do Resend.
    let pedidos = 0
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('sendCasaMenu')) pedidos += 1
    })
    await page.getByRole('button', { name: 'Enviar por e-mail' }).click()
    await responder(page, 'Cancelar')
    expect(pedidos).toBe(0)
    await page.getByRole('button', { name: 'Enviar por e-mail' }).click()
    await responder(page, 'Enviar e-mail')
    // A primeira chamada procura a chave antes de responder: com a suíte completa, passa de 5 s.
    await expect(page.getByRole('alert')).toContainText('ainda não está configurado', {
      timeout: 15_000,
    })
    expect(pedidos).toBe(1)
  })

  test('cardápio: preencher com o texto do e-mail, sem salvar sozinho (LIFE-82)', async ({
    page,
  }, info) => {
    await abrirAbaDaCasa(page, 'Cardápio')
    const semana = page.getByRole('region', { name: /^Semana de/ })
    const colar = async (texto: string) => {
      await semana.getByText('Preencher com o texto do e-mail').click()
      await semana.getByLabel('Texto do e-mail').fill(texto)
      await acionarBotao(semana.getByRole('button', { name: 'Preencher o cardápio' }))
    }
    await colar('Oi, tudo bem?')
    await expect(semana.getByRole('alert')).toContainText('Nenhum dia da semana foi reconhecido')
    await semana.getByText('Preencher com o texto do e-mail').click()
    await colar(
      `Cardápio de 04 a 08 de janeiro de 2027

Segunda-feira
Jantar: Frango com batata

Terça-feira
Jantar: Massa

LISTA DE COMPRAS
Carnes e proteínas
- Frango: 1,3 kg
Legumes e verduras
- Batata: 2 kg

VERIFICAR SE JÁ TEMOS EM CASA
- Azeite

PREPARAÇÕES QUE PODEM SER ADIANTADAS
- Temperar o frango`,
    )
    await expect(semana).toHaveAccessibleName(/04\/01 a 10/)
    await expect(semana.getByRole('status')).toContainText(
      '2 pratos, 2 ingredientes e 1 preparação. Nada foi salvo ainda.',
    )
    await expect(page.getByLabel('Prato de Segunda-feira')).toHaveValue('Frango com batata')
    await expect(page.getByLabel('Ingredientes')).toHaveValue('Frango: 1,3 kg\nBatata: 2 kg')
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations).toEqual([])
    if (process.env.CAPTURA)
      await semana.screenshot({ path: `${process.env.CAPTURA}/l82-${info.project.name}.png` })

    // Recarregar sem salvar não deixa nada gravado.
    await page.reload()
    await abrirAbaDaCasa(page, 'Cardápio')
    await expect(page.getByText('Nenhum cardápio salvo ainda.')).toBeVisible()
    await colar('04/01 a 08/01\nSegunda: Sopa')
    await acionarBotao(page.getByRole('button', { name: 'Salvar cardápio' }))
    await expect(page.getByText('Cardápio salvo.')).toBeVisible()

    // Outro texto para a mesma semana avisa que substitui e mantém o que não traz.
    await colar('04/01 a 08/01\nTerça: Ovos')
    await expect(semana.getByRole('status')).toContainText('muda se você salvar')
    await expect(page.getByLabel('Prato de Segunda-feira')).toHaveValue('Sopa')
    await expect(page.getByLabel('Prato de Terça-feira')).toHaveValue('Ovos')
    await acionarBotao(page.getByRole('button', { name: 'Descartar alterações' }))
    await expect(page.getByLabel('Prato de Terça-feira')).toHaveValue('')
  })

  test('cardápio: prato feito desconta do estoque só após confirmar, e uma vez (LIFE-84)', async ({
    page,
  }, info) => {
    await abrirAbaDaCasa(page, 'Estoque')
    for (const [nome, quantidade] of [
      ['Frango', '2'],
      ['Batata', '3'],
      ['Cenoura', '1'],
    ] as const) {
      await page.locator('#casa-produto-nome').fill(nome)
      await page.locator('#casa-produto-qtd').fill(quantidade)
      await page.locator('#casa-produto-unidade').selectOption('kg')
      await acionarBotao(page.getByRole('button', { name: 'Adicionar produto' }))
      await expect(page.getByText(`${nome}: salvo.`)).toBeVisible()
      await expect(page.locator('#casa-produto-nome')).toBeFocused()
    }
    await abrirAbaDaCasa(page, 'Cardápio')
    await page.getByLabel('Prato de Segunda-feira').fill('Frango com batata')
    await page.getByLabel('Prato de Terça-feira').fill('Sopa de batata')
    await page.getByLabel('Ingredientes').fill('Frango: 1,5 kg\nBatata: 2 kg\nSal')
    await acionarBotao(page.getByRole('button', { name: 'Salvar cardápio' }))

    const feitos = page.getByRole('region', { name: 'Pratos feitos' })
    const segunda = feitos.getByRole('button', { name: /estoque, Segunda-feira/ })
    await acionarBotao(segunda)
    const revisao = page.getByRole('region', { name: 'Descontar do estoque: Frango com batata' })
    await expect(revisao.getByLabel('Quantidade 1')).toHaveValue('1,5')
    // A batata serve a dois pratos: a quantidade fica para a pessoa dizer.
    await expect(revisao.getByLabel('Produto 2')).toHaveValue('Batata')
    await expect(revisao.getByLabel('Quantidade 2')).toHaveValue('')
    await revisao.getByLabel('Quantidade 2').fill('5')
    await acionarBotao(revisao.getByRole('button', { name: 'Confirmar no estoque' }))
    await expect(revisao.getByRole('alert')).toContainText('Há só 3 kg de "Batata"')
    await revisao.getByLabel('Quantidade 2').fill('1')
    await acionarBotao(revisao.getByRole('button', { name: 'Outro produto' }))
    await revisao.getByLabel('Produto 3').fill('Cenoura')
    await revisao.getByLabel('Quantidade 3').fill('0,5')
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations).toEqual([])
    if (process.env.CAPTURA)
      await revisao.screenshot({ path: `${process.env.CAPTURA}/l84-${info.project.name}.png` })

    // Desistir não muda nada, e o dia continua disponível.
    await acionarBotao(revisao.getByRole('button', { name: 'Agora não' }))
    await acionarBotao(segunda)
    await revisao.getByLabel('Quantidade 2').fill('1')
    await cliqueDuplo(revisao.getByRole('button', { name: 'Confirmar no estoque' }))
    await expect(
      feitos.getByText('Segunda-feira: 2 produtos descontados do estoque.'),
    ).toBeVisible()
    await page.reload()
    await abrirAbaDaCasa(page, 'Cardápio')
    await expect(feitos.getByText('Já descontado')).toBeVisible()
    await expect(segunda).toHaveCount(0)
    await expect(feitos.getByRole('button', { name: /estoque, Terça-feira/ })).toBeVisible()
    await abrirAbaDaCasa(page, 'Estoque')
    const estoque = page.getByRole('region', { name: 'Produtos e estoque' })
    await expect(estoque.getByText('0,5 kg', { exact: true })).toBeVisible()
    await expect(estoque.getByText('2 kg', { exact: true })).toBeVisible()
    await expect(estoque.getByText('1 kg', { exact: true })).toBeVisible()
  })

  test('estoque: cadastro, mínimo e ditado com revisão (LIFE-14)', async ({ page }) => {
    // Ditado simulado: o navegador de teste não tem serviço de voz.
    await page.addInitScript(() => {
      class Ditado {
        onresult: ((evento: unknown) => void) | null = null
        onend: (() => void) | null = null
        falou = false
        start(): void {
          if (this.falou) return
          this.falou = true
          const frase = { 0: { transcript: 'dois quilos de arroz seis ovos' }, isFinal: true }
          setTimeout(() => this.onresult?.({ results: [frase] }))
        }
        stop(): void {
          setTimeout(() => this.onend?.())
        }
        abort(): void {}
      }
      Object.assign(window, { SpeechRecognition: Ditado, webkitSpeechRecognition: Ditado })
    })
    await abrirCasa(page)
    await abrirAbaDaCasa(page, 'Estoque')
    const estoque = page.getByRole('region', { name: 'Produtos e estoque' })
    await estoque.getByLabel('Produto', { exact: true }).fill('Arroz')
    await estoque.getByLabel('Quantidade').fill('0,5')
    await estoque.getByLabel('Unidade').selectOption('kg')
    await estoque.getByLabel('Mínimo (opcional)').fill('1')
    await acionarBotao(estoque.getByRole('button', { name: 'Adicionar produto' }))
    await expect(estoque.getByText('0,5 kg', { exact: true })).toBeVisible()
    await expect(estoque.getByText('Abaixo do mínimo de 1 kg')).toBeVisible()
    await expect(estoque.getByText('Arroz: salvo.')).toBeVisible()

    // Toques seguidos somam todos; editar um produto que mudou avisa antes de sobrescrever.
    await acionarBotao(estoque.getByRole('button', { name: 'Editar Arroz' }))
    await acionarBotao(estoque.getByRole('button', { name: 'Pôr 1 em Arroz' }))
    await acionarBotao(estoque.getByRole('button', { name: 'Pôr 1 em Arroz' }))
    await expect(estoque.getByText('2,5 kg', { exact: true })).toBeVisible()
    await estoque.getByLabel('Quantidade').fill('1,5')
    await acionarBotao(estoque.getByRole('button', { name: 'Salvar alterações' }))
    await expect(estoque.getByRole('alert')).toContainText('mudou enquanto você editava')
    await acionarBotao(estoque.getByRole('button', { name: 'Salvar alterações' }))
    await expect(estoque.getByText('Arroz: salvo.')).toBeVisible()
    await expect(estoque.getByText('1,5 kg', { exact: true })).toBeVisible()
    await expect(estoque.getByText(/Abaixo do mínimo/)).toHaveCount(0)

    await acionarBotao(page.getByRole('button', { name: 'Ditar', exact: true }))
    await expect(page.getByLabel('Itens e quantidades')).toHaveValue(
      'dois quilos de arroz seis ovos',
    )
    await acionarBotao(page.getByRole('button', { name: 'Parar ditado' }))
    await expect(page.getByRole('button', { name: 'Revisar itens' })).toBeEnabled()
    await acionarBotao(page.getByRole('button', { name: 'Revisar itens' }))
    const revisao = page.getByRole('region', { name: 'Conferir a contagem' })
    await expect(revisao.getByText('Substitui o que há: 1,5 kg')).toBeVisible()
    await expect(revisao.getByLabel('Produto 2')).toHaveValue('ovos')
    await expect(estoque.getByText('1,5 kg', { exact: true })).toBeVisible()
    await revisao.getByLabel('Quantidade 1').fill('2,5')
    const acessibilidade = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(acessibilidade.violations, 'violações em Estoque').toEqual([])
    await acionarBotao(revisao.getByRole('button', { name: 'Confirmar no estoque' }))
    await expect(estoque.getByText('2,5 kg', { exact: true })).toBeVisible()
    await expect(estoque.getByText('6 un.', { exact: true })).toBeVisible()
    await expect(estoque.getByText('2 produtos atualizados.')).toBeVisible()

    await acionarBotao(estoque.getByRole('button', { name: 'Arquivar ovos' }))
    await expect(estoque.getByText('Arquivados (1)')).toBeVisible()
  })

  test('estoque: validade, categoria, marca e dono, com aviso (LIFE-80)', async ({
    page,
  }, info) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirAbaDaCasa(page, 'Estoque')
    const estoque = page.getByRole('region', { name: 'Produtos e estoque' })
    const logo = estoque.getByRole('region', { name: /Perto de vencer/ })
    const validade = new Date(`${todayLisbon()}T12:00:00Z`)
    validade.setUTCDate(validade.getUTCDate() + 3)
    const data = validade.toISOString().slice(0, 10)
    await estoque.getByLabel('Produto', { exact: true }).fill('Iogurte')
    await estoque.getByLabel('Quantidade').fill('2')
    await estoque.getByText('Validade, categoria, marca e dono (opcional)').click()
    await estoque.getByLabel('Validade').fill(data)
    await estoque.getByLabel('Categoria').fill('Laticínios')
    await estoque.getByLabel('Marca').fill('Vale Verde')
    await estoque.getByLabel('De quem é').selectOption({ label: 'Ana' })
    await acionarBotao(estoque.getByRole('button', { name: 'Adicionar produto' }))
    const detalhes = `Vale Verde · Laticínios · de Ana · validade ${dataBr(data)}`
    await expect(estoque.getByText(detalhes)).toBeVisible()
    await expect(logo).toContainText('Iogurte: Vence em 3 dias')
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations, 'estoque com dados opcionais').toEqual([])
    if (process.env.CAPTURA)
      await estoque.screenshot({ path: `${process.env.CAPTURA}/l80-${info.project.name}.png` })

    // Mudar a quantidade não apaga os outros dados, nem depois de recarregar.
    await acionarBotao(estoque.getByRole('button', { name: 'Pôr 1 em Iogurte' }))
    await expect(estoque.getByText('3 un.', { exact: true })).toBeVisible()
    await page.reload()
    await abrirAbaDaCasa(page, 'Estoque')
    await expect(estoque.getByText('3 un.', { exact: true })).toBeVisible()
    await expect(estoque.getByText(detalhes)).toBeVisible()
    await acionarBotao(estoque.getByRole('button', { name: 'Editar Iogurte' }))
    await expect(estoque.getByLabel('Validade')).toHaveValue(data)
    await estoque.getByLabel('Validade').fill('')
    await estoque.getByLabel('De quem é').selectOption({ label: 'De todos' })
    await acionarBotao(estoque.getByRole('button', { name: 'Salvar alterações' }))
    await expect(estoque.getByText('Vale Verde · Laticínios', { exact: true })).toBeVisible()
    await expect(logo).toHaveCount(0)
  })

  // O WebKit bloqueava o envio depois de o app esvaziar a data.
  test('estoque: validade esvaziada pelo app não trava o próximo cadastro (LIFE-127)', async ({
    page,
    isMobile,
  }) => {
    await abrirCasa(page)
    await abrirAbaDaCasa(page, 'Estoque')
    const estoque = page.getByRole('region', { name: 'Produtos e estoque' })
    const validade = estoque.getByLabel('Validade')
    const adicionar = async (nome: string) => {
      await estoque.getByLabel('Produto', { exact: true }).fill(nome)
      await estoque.getByLabel('Quantidade').fill('1')
      await acionarBotao(estoque.getByRole('button', { name: 'Adicionar produto' }))
    }
    await estoque.getByText('Validade, categoria, marca e dono (opcional)').click()
    await validade.fill('2027-03-05')
    await adicionar('Iogurte')
    await expect(estoque.getByText('Iogurte: salvo.')).toBeVisible()
    await adicionar('Leite')
    await expect(estoque.getByText('Leite: salvo.')).toBeVisible()

    await acionarBotao(estoque.getByRole('button', { name: 'Editar Iogurte' }))
    await expect(validade).toHaveValue('2027-03-05')
    await acionarBotao(estoque.getByRole('button', { name: 'Cancelar' }))
    await adicionar('Queijo')
    await expect(estoque.getByText('Queijo: salvo.')).toBeVisible()

    // Data pela metade continua barrada. No celular, a data vem do seletor do sistema.
    if (isMobile) return
    await validade.focus()
    await page.keyboard.press('0')
    await page.keyboard.press('3')
    await adicionar('Manteiga')
    await expect
      .poll(() => validade.evaluate((campo: HTMLInputElement) => campo.validity.badInput))
      .toBe(true)
    await expect(estoque.getByRole('button', { name: 'Editar Manteiga' })).toHaveCount(0)
  })

  test('compra entra no estoque só após confirmar, e uma vez só (LIFE-14)', async ({ page }) => {
    await adicionarPessoas(page, ['Ana'])
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Feira')
    await page.locator('#casa-item-0-qtd').fill('3')
    await registrarCompra(page)
    const revisao = page.getByRole('region', { name: 'Pôr no estoque: Feira' })
    await expect(revisao).toBeVisible()
    await acionarBotao(revisao.getByRole('button', { name: 'Agora não' }))
    await abrirAbaDaCasa(page, 'Estoque')
    await expect(page.getByText('Nenhum produto no estoque ainda.')).toBeVisible()

    const historico = await abrirHistorico(page)
    const por = historico.getByRole('button', { name: 'Pôr Feira no estoque' })
    await acionarBotao(por)
    await cliqueDuplo(revisao.getByRole('button', { name: 'Confirmar no estoque' }))
    await expect(page.getByText('1 item entrou no estoque.')).toBeVisible()
    await expect(por).toHaveCount(0)
    await abrirAbaDaCasa(page, 'Estoque')
    await expect(page.getByText('3 un.', { exact: true })).toBeVisible()
  })

  test('recibo lido preenche itens editáveis e só grava ao registrar (LIFE-11)', async ({
    page,
  }) => {
    // Resposta simulada: o Cloud Vision não roda nos emuladores.
    let enviado = { mimeType: '', imageBase64: '' }
    await page.route('**/readReceipt', (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      enviado = route.request().postDataJSON().data
      return route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: {
          result: {
            rawText: 'ARROZ 2,50',
            lines: [{ text: 'ARROZ', amountCents: 250 }],
            totalCents: 250,
            warnings: [],
          },
        },
      })
    })
    await adicionarPessoas(page, ['Ana'])
    await abrirNovaCompra(page)
    await page
      .locator('#casa-recibo-arquivo')
      .setInputFiles({ name: 'recibo.png', mimeType: 'image/png', buffer: await fotoGrande(page) })
    await page.getByLabel('Autorizo enviar esta foto para leitura').check()
    await acionarBotao(page.getByRole('button', { name: 'Ler recibo' }))
    await expect(page.locator('#casa-item-0-nome')).toHaveValue('ARROZ')
    await expect(page.locator('#casa-item-0-preco')).toHaveValue('2,50')
    // A foto passa de 4 MB; o que sai do aparelho é um JPEG dentro do limite da função.
    expect(enviado.mimeType).toBe('image/jpeg')
    const bytes = Buffer.from(enviado.imageBase64, 'base64')
    expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]))
    expect(bytes.length).toBeLessThan(LIMITE_DA_FOTO)

    // Ainda é só rascunho: sair pergunta antes, e ficar mantém os itens lidos.
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await responder(page, 'Cancelar')
    await expect(page.locator('#casa-item-0-nome')).toHaveValue('ARROZ')
    await page.locator('#casa-compra-descricao').fill('Recibo')
    await page.locator('#casa-item-0-preco').fill('3,00')
    await registrarCompra(page)
    await compraSalva(page)
    const historico = await abrirHistorico(page)
    await expect(historico.getByText(/3,00/)).toHaveCount(1)
  })
})

const LIMITE_DA_FOTO = 4 * 1024 * 1024

/** PNG de ruído acima de 4 MB, como uma foto de celular. */
async function fotoGrande(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1200
    const context = canvas.getContext('2d')!
    const image = context.createImageData(1600, 1200)
    for (let i = 0; i < image.data.length; i += 1)
      image.data[i] = i % 4 === 3 ? 255 : Math.random() * 256
    context.putImageData(image, 0, 0)
    return canvas.toDataURL('image/png').split(',')[1] ?? ''
  })
  const foto = Buffer.from(base64, 'base64')
  expect(foto.length).toBeGreaterThan(LIMITE_DA_FOTO)
  return foto
}

/** Arroz (2 kg) e Leite comprados, Café por comprar, e tudo já na conta. */
async function listaComprada(page: Page): Promise<void> {
  await abrirAbaDaCasa(page, 'Resumo')
  await page.locator('#casa-item-qtd').fill('2 kg')
  for (const nome of ['Arroz', 'Leite', 'Café']) {
    await page.locator('#casa-item-nome').fill(nome)
    await page.locator('#casa-item-nome').press('Enter')
  }
  await page.getByRole('checkbox', { name: /Arroz/ }).check()
  await page.getByRole('checkbox', { name: 'Leite' }).check()
  await listaEnviada(page)
}

async function listaEnviada(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          () => Object.keys(localStorage).filter((key) => key.startsWith('lifeos.fila')).length,
        ),
      { timeout: 20_000 },
    )
    .toBe(0)
}

async function concluirLista(page: Page, total: string): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Concluir compra' }))
  await expect(page.getByRole('heading', { name: 'Concluir compra: Compras' })).toBeVisible()
  await page.getByLabel('Total da nota').fill(total)
}

test.describe('Casa: concluir a lista de compras (LIFE-121)', () => {
  let email = ''
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('concluir')
    await signUpAndEnter(page, email)
    await abrirCasa(page)
  })

  // Por CSS: com a compra aberta, a lista fica escondida, mas continua viva.
  const itensDaLista = (page: Page) => page.locator('section[aria-labelledby=casa-lista] li label')

  test('confere, divide o total e tira da lista só o que foi comprado', async ({ page }) => {
    // Sem pessoas, leva ao cadastro, como em Nova compra.
    await listaComprada(page)
    await acionarBotao(page.getByRole('button', { name: 'Concluir compra' }))
    await expect(page.getByText('Cadastre pelo menos uma pessoa')).toBeVisible()
    await adicionarPessoas(page, ['Ana', 'Bruno', 'Carla'])
    await abrirAbaDaCasa(page, 'Resumo')

    await acionarBotao(page.getByRole('button', { name: 'Concluir compra' }))
    const comprado = page.getByRole('region', { name: 'Comprado (2)', exact: true })
    await expect(comprado.getByRole('listitem')).toHaveText(['Arroz (2 kg)', 'Leite'])
    const faltou = page.getByRole('region', { name: 'Não comprado (1)' })
    await expect(faltou.getByRole('listitem')).toHaveText(['Café'])
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('Compras')
    await acionarBotao(page.getByRole('button', { name: 'Continuar' }))
    await expect(page.getByRole('alert')).toHaveText('Informe o total da nota.')
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations).toEqual([])

    await page.getByLabel('Total da nota').fill('10,00')
    await irParaEtapa(page, 'Revisão')
    await expect(page.getByText('Arroz (2 kg), Leite')).toBeVisible()
    await cliqueDuplo(page.getByRole('button', { name: 'Registrar compra' }))
    await compraSalva(page)
    // Um item só, com o nome da lista: não vira produto do estoque.
    const historico = await abrirHistorico(page)
    await expect(historico.getByText('Itens da lista: Arroz (2 kg), Leite')).toHaveCount(1)
    await expect(historico.getByRole('button', { name: /no estoque/ })).toHaveCount(0)

    await acionarBotao(historico.getByRole('button', { name: 'Editar Compras' }))
    await page.locator('#casa-compra-descricao').fill('Feira')
    await irParaEtapa(page, 'Revisão')
    await acionarBotao(page.getByRole('button', { name: 'Salvar mudanças' }))
    await compraSalva(page)
    await expect(historico.getByText(/Feira/).first()).toBeVisible()
    await expect(historico.getByText('Itens da lista: Arroz (2 kg), Leite')).toHaveCount(1)

    await abrirAbaDaCasa(page, 'Resumo')
    await expect(itensDaLista(page)).toHaveText(['Café'])
    await expect(page.getByRole('button', { name: 'Concluir compra' })).toBeDisabled()
    const saldos = page.getByRole('region', { name: 'Saldos e acertos' })
    await expect(saldos.getByText(/Bruno paga .*3,33 a Ana/)).toBeVisible()
    await expect(saldos.getByText(/Carla paga .*3,33 a Ana/)).toBeVisible()
  })

  test('resposta perdida não registra duas vezes', async ({ page }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await listaComprada(page)
    const envios = await perderPrimeiraResposta(page, 'saveCasaPurchase')
    await concluirLista(page, '10,00')
    await registrarCompra(page)
    await expect(page.getByRole('alert')).toContainText('Não houve resposta do servidor.')
    // Tempo para a lista ao vivo já mostrar os itens fora dela: o reenvio não pode depender deles.
    await expect(itensDaLista(page)).toHaveText(['Café'])
    await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
    await compraSalva(page)
    expect(envios()).toBe(2)
    const historico = await abrirHistorico(page)
    await expect(historico.getByText('Itens da lista: Arroz (2 kg), Leite')).toHaveCount(1)
  })

  test('lista mudada durante a conclusão pede nova conferência', async ({ page, browser }) => {
    test.setTimeout(90_000)
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await listaComprada(page)
    const outro = await (await browser.newContext()).newPage()
    await outro.goto('/entrar')
    await outro.getByLabel('E-mail').fill(email)
    await outro.getByLabel('Senha').fill(TEST_PASSWORD)
    await outro.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(outro).toHaveURL(/\/hoje$/)
    await abrirCasa(outro)

    // Mudou antes do envio: a própria tela percebe.
    await concluirLista(page, '10,00')
    await irParaEtapa(page, 'Revisão')
    await outro.getByRole('checkbox', { name: 'Café' }).check()
    await listaEnviada(outro)
    await expect(itensDaLista(page).filter({ hasText: 'Café' }).locator('input')).toBeChecked()
    const registrar = page.getByRole('button', { name: 'Registrar compra' })
    await acionarBotao(registrar)
    await expect(page.getByRole('alert')).toContainText('A lista mudou depois da conferência.')
    await expect(page.getByRole('region', { name: 'Comprado (3)', exact: true })).toBeVisible()
    await expect(page.getByLabel('Total da nota')).toHaveValue('10,00')

    // Mudou com o pedido a caminho: quem percebe é o servidor.
    await page.route('**/saveCasaPurchase', async (route) => {
      if (route.request().method() === 'POST') {
        await outro.getByRole('checkbox', { name: 'Leite' }).uncheck()
        await listaEnviada(outro)
      }
      await route.continue()
    })
    await registrarCompra(page)
    await expect(page.getByRole('alert')).toContainText('A lista mudou depois da conferência.')
    await expect(page.getByRole('heading', { name: /Conferência/ })).toBeVisible()
    await page.unroute('**/saveCasaPurchase')
    await expect(itensDaLista(outro)).toHaveCount(3)
    await expect(itensDaLista(page).filter({ hasText: 'Leite' }).locator('input')).not.toBeChecked()

    // Conferindo de novo, registra só o que continua marcado.
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await responder(page, 'Descartar')
    await concluirLista(page, '8,00')
    await registrarCompra(page)
    await compraSalva(page)
    const historico = await abrirHistorico(page)
    await expect(historico.getByText('Itens da lista: Arroz (2 kg), Café')).toHaveCount(1)
    await expect(itensDaLista(outro)).toHaveText(['Leite'])
    await outro.context().close()
  })

  test('sem internet explica, e as marcas não se perdem', async ({ page }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await listaComprada(page)
    await concluirLista(page, '10,00')
    await page.context().setOffline(true)
    await expect(page.getByRole('status').filter({ hasText: 'não dá para concluir' })).toBeVisible()
    await registrarCompra(page)
    await expect(page.getByRole('alert')).toContainText('não dá para concluir a compra agora')
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await responder(page, 'Descartar')
    await expect(page.getByRole('button', { name: 'Concluir compra' })).toBeDisabled()
    await expect(page.getByText('O que você marcou continua guardado.')).toBeVisible()
    await page.getByRole('checkbox', { name: 'Café' }).check()

    await page.context().setOffline(false)
    await listaEnviada(page)
    await expect(page.getByText('3 de 3 comprados')).toBeVisible()
    await concluirLista(page, '10,00')
    await registrarCompra(page)
    await compraSalva(page)
    await abrirAbaDaCasa(page, 'Resumo')
    await expect(page.getByText('A lista está vazia.')).toBeVisible()
  })
})

test('Casa: morador se vincula por convite, e desfazer preserva os saldos (LIFE-73)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const convidado = uniqueEmail('morador')
  await signUpAndEnter(page, uniqueEmail('dono-casa'))
  await criarEspaco(page, 'Casa vinculada')

  await abrirCasa(page)
  await adicionarPessoas(page, ['Ana', 'Bruno', 'Clara'])
  const pessoas = page.getByRole('region', { name: 'Pessoas' })
  const linha = (alvo: Locator, nome: string) =>
    alvo.getByRole('listitem').filter({ hasText: nome })

  await acionarBotao(pessoas.getByRole('button', { name: /Sou eu.*Ana/ }))
  await expect(linha(pessoas, 'Ana').getByText('Você')).toBeVisible({ timeout: 15_000 })
  await expect(pessoas.getByRole('button', { name: /Sou eu/ })).toHaveCount(0)

  // Compra entre todos: Bruno e Clara ainda não têm conta.
  await abrirNovaCompra(page)
  await preencherCompra(page, 'Mercado')
  await registrarCompra(page)
  await expect(page.getByText(/Compra .*registrada/)).toBeVisible({ timeout: 15_000 })
  const saldos = async () => {
    await abrirAbaDaCasa(page, 'Acertos')
    const regiao = page.getByRole('region', { name: 'Saldos' })
    await expect(regiao.getByText(/a receber/).first()).toBeVisible()
    return regiao.innerText()
  }
  const antes = await saldos()

  await abrirAbaDaCasa(page, 'Pessoas')
  await pessoas.getByRole('link', { name: 'Convidar Bruno' }).click()
  await expect(page.getByLabel('Quem é na Casa').locator('option:checked')).toHaveText('Bruno')
  await expect(page.getByLabel('Quem é na Casa')).not.toContainText('Ana')
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations, 'violações em /espacos').toEqual([])
  const convite = await enviarConvite(page, convidado)

  const outro = await browser.newContext()
  const morador = await outro.newPage()
  await signUpAndEnter(morador, convidado)
  await confirmEmail(morador, convidado)
  await morador.goto(convite)
  await morador.getByRole('button', { name: 'Já confirmei o e-mail' }).click()
  await expect(morador.getByRole('status')).toContainText('vinculada ao seu cadastro na Casa', {
    timeout: 15_000,
  })
  await abrirCasa(morador)
  await abrirAbaDaCasa(morador, 'Pessoas')
  const doMorador = morador.getByRole('region', { name: 'Pessoas' })
  await expect(linha(doMorador, 'Bruno').getByText('Você')).toBeVisible()
  await expect(linha(doMorador, 'Ana').getByText('Conta vinculada')).toBeVisible()
  // O morador só mexe no próprio vínculo.
  await expect(doMorador.getByRole('button', { name: 'Desfazer vínculo de Ana' })).toHaveCount(0)
  await expect(doMorador.getByRole('link', { name: /Convidar/ })).toHaveCount(0)

  await acionarBotao(doMorador.getByRole('button', { name: 'Desfazer vínculo de Bruno' }))
  await responder(morador, 'Desfazer vínculo')
  await expect(linha(doMorador, 'Bruno').getByText('Você')).toHaveCount(0, { timeout: 15_000 })
  await outro.close()

  await abrirCasa(page)
  await abrirAbaDaCasa(page, 'Pessoas')
  await expect(linha(pessoas, 'Bruno').getByText('Conta vinculada')).toHaveCount(0)
  await expect(pessoas.getByRole('link', { name: 'Convidar Bruno' })).toBeVisible()
  expect(await saldos()).toBe(antes)
})

/** Casa com Ana (a conta de `page`, dona) e Bruno, que entra por convite como leitor em outra sessão. */
async function casaComLeitor(page: Page, browser: Browser): Promise<Page> {
  const convidado = uniqueEmail('leitor-casa')
  await signUpAndEnter(page, uniqueEmail('dono-casa'))
  await criarEspaco(page, 'Casa com leitor')
  await abrirCasa(page)
  await adicionarPessoas(page, ['Ana', 'Bruno'])
  const pessoas = page.getByRole('region', { name: 'Pessoas' })
  await acionarBotao(pessoas.getByRole('button', { name: /Sou eu.*Ana/ }))
  await expect(pessoas.getByText('Você')).toBeVisible({ timeout: 15_000 })
  await pessoas.getByRole('link', { name: 'Convidar Bruno' }).click()
  const convite = await enviarConvite(page, convidado)

  const morador = await (await browser.newContext()).newPage()
  await signUpAndEnter(morador, convidado)
  await confirmEmail(morador, convidado)
  await morador.goto(convite)
  await morador.getByRole('button', { name: 'Já confirmei o e-mail' }).click()
  await expect(morador.getByRole('status')).toContainText('vinculada ao seu cadastro na Casa', {
    timeout: 15_000,
  })
  return morador
}

test('Casa: só participantes veem o acordo; editar guarda a versão anterior (LIFE-15)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const morador = await casaComLeitor(page, browser)
  await abrirCasa(morador)
  await abrirAbaDaCasa(morador, 'Acordos da casa')
  const doMorador = morador.getByRole('region', { name: 'Acordos da casa' })
  await expect(doMorador.getByText('Nenhum acordo ainda.')).toBeVisible()

  await abrirCasa(page)
  await abrirAbaDaCasa(page, 'Acordos da casa')
  const acordos = page.getByRole('region', { name: 'Acordos da casa' })
  const criar = async (texto: string, comBruno: boolean) => {
    await acordos.getByLabel('Acordo', { exact: true }).fill(texto)
    await acordos.getByLabel('Vale desde').fill('2026-12-01')
    await acordos.getByRole('checkbox', { name: 'Bruno' }).setChecked(comBruno)
    await acionarBotao(acordos.getByRole('button', { name: 'Adicionar acordo' }))
    await expect(acordos.getByRole('listitem').filter({ hasText: texto })).toBeVisible()
    await expect(acordos.getByText('Acordo salvo.')).toBeVisible()
  }
  await expect(acordos.getByRole('checkbox', { name: 'Bruno' })).toBeChecked()
  await criar('Presente surpresa', false)
  await criar('Silêncio às 22h', true)
  await expect(doMorador.getByText('Silêncio às 22h')).toBeVisible()
  await expect(doMorador.getByText('Presente surpresa')).toHaveCount(0)

  // O convite entra como leitor: vê o acordo, sem botões que seriam recusados.
  await expect(doMorador.getByRole('button')).toHaveCount(0)

  await acionarBotao(acordos.getByRole('button', { name: 'Editar acordo: Silêncio às 22h' }))
  await acordos.getByLabel('Acordo', { exact: true }).fill('Silêncio às 23h')
  await acordos.getByLabel('Vale desde').fill('2026-12-15')
  await acionarBotao(acordos.getByRole('button', { name: 'Salvar alterações' }))
  await expect(acordos.getByText('Acordo salvo.')).toBeVisible()
  await expect(doMorador.getByText('Silêncio às 23h')).toBeVisible()
  await expect(acordos.getByText(/Desde 15\/12\/2026, entre .*Bruno/)).toBeVisible()
  await acordos.getByText('Versões anteriores (1)').click()
  await expect(acordos.getByText('Silêncio às 22h')).toBeVisible()
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])

  await acionarBotao(acordos.getByRole('button', { name: 'Arquivar acordo: Silêncio às 23h' }))
  await expect(doMorador.getByRole('heading', { name: 'Arquivados' })).toBeVisible()
  await morador.context().close()
  await page.reload()
  await abrirAbaDaCasa(page, 'Acordos da casa')
  await expect(
    acordos.getByRole('button', { name: 'Reativar acordo: Silêncio às 23h' }),
  ).toBeVisible()
  await expect(acordos.getByText('Presente surpresa')).toBeVisible()
})

test('Casa: o leitor vê tudo, sem formulários nem botões que seriam recusados (LIFE-85)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const leitor = await casaComLeitor(page, browser)

  await abrirCasa(page)
  await abrirAbaDaCasa(page, 'Pessoas')
  await page.getByLabel('Nome do casal ou grupo').fill('Casal AB')
  await page.getByRole('checkbox', { name: 'Ana' }).check()
  await page.getByRole('checkbox', { name: 'Bruno' }).check()
  await acionarBotao(page.getByRole('button', { name: 'Adicionar casal ou grupo' }))
  await expect(page.getByRole('button', { name: 'Editar Casal AB' })).toBeVisible()
  // O formulário devolve o foco ao nome depois de salvar: sem esperar, ele levaria a próxima tecla.
  await expect(page.getByLabel('Nome do casal ou grupo')).toBeFocused()
  await abrirAbaDaCasa(page, 'Resumo')
  await page.locator('#casa-item-nome').fill('Leite')
  await acionarBotao(page.getByRole('button', { name: 'Adicionar à lista' }))
  await page.getByRole('checkbox', { name: 'Leite' }).check()
  await expect(page.getByText('1 de 1 comprados')).toBeVisible()
  await abrirNovaCompra(page)
  await preencherCompra(page, 'Mercado')
  await registrarCompra(page)
  await expect(page.getByText('Compra registrada.')).toBeVisible()
  await abrirAbaDaCasa(page, 'Estoque')
  await page.locator('#casa-produto-nome').fill('Arroz')
  await page.locator('#casa-produto-qtd').fill('2')
  await acionarBotao(page.getByRole('button', { name: 'Adicionar produto' }))
  await expect(page.getByText('Arroz: salvo.')).toBeVisible()
  await abrirAbaDaCasa(page, 'Cardápio')
  await page.getByLabel('Prato de Segunda').fill('Sopa')
  await page.locator('#casa-cardapio-ingredientes').fill('Batata: 2 kg')
  await acionarBotao(page.getByRole('button', { name: 'Salvar cardápio' }))
  await expect(page.getByText('Cardápio salvo.')).toBeVisible()

  await abrirCasa(leitor)
  await expect(leitor.getByText('Você tem acesso de leitura neste espaço.')).toBeVisible()
  // No +, sobra só o que grava na conta dele, e não no espaço (LIFE-98).
  await leitor.getByRole('button', { name: 'Criar', exact: true }).click()
  await expect(leitor.locator('[role=menu] [role=menuitem], [role=dialog] li button')).toHaveText([
    'Lançamento',
    'Música',
  ])
  await leitor.keyboard.press('Escape')
  const main = leitor.getByRole('main')
  const conferir = async (tela: string, textos: (string | RegExp)[], botoes: RegExp[] = []) => {
    for (const texto of textos) {
      await expect(main.getByText(texto).first(), tela).toBeVisible()
    }
    await expect(main.locator('input, select, textarea, form'), tela).toHaveCount(0)
    await expect(main.getByRole('button'), tela).toHaveText(botoes)
    const acessivel = await new AxeBuilder({ page: leitor })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(acessivel.violations, tela).toEqual([])
  }
  // Em Pessoas, desfazer o próprio vínculo é a única ação que o servidor aceita dele.
  await conferir('Resumo', ['Leite', 'Comprado', /Bruno paga .*5[,.]00/], [/Compartilhar/])
  await abrirAbaDaCasa(leitor, 'Pessoas')
  await conferir('Pessoas', ['Ana', 'Bruno', 'Casal AB'], [/Desfazer vínculo de Bruno/])
  await abrirAbaDaCasa(leitor, 'Estoque')
  await conferir('Estoque', ['Arroz', /2 un/])
  await abrirAbaDaCasa(leitor, 'Cardápio')
  await conferir('Cardápio', ['Sopa', 'Batata: 2 kg'], [/Semana anterior/, /Próxima semana/])
  await abrirAbaDaCasa(leitor, 'Acordos da casa')
  await conferir('Acordos', ['Nenhum acordo ainda.'])
  await abrirAbaDaCasa(leitor, 'Acertos')
  await conferir('Saldos', [/Bruno paga .*5[,.]00/])
  await abrirAbaDaCasa(leitor, 'Compras')
  await conferir('Compras', [/Mercado/, 'Como foi dividida'])
  // No relatório, só os filtros: nada de formulário de orçamento.
  await abrirAbaDaCasa(leitor, 'Relatórios')
  await expect(leitor.getByTestId('casa-relatorio-total')).toHaveText(/10[,.]00/)
  await expect(main.locator('form')).toHaveCount(0)
  await expect(main.getByRole('button')).toHaveCount(0)
  await leitor.context().close()
})

// Mora aqui porque usa o mesmo convite de leitor.
test('Coleções: o leitor vê os itens, sem ações que seriam recusadas (LIFE-102)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const leitor = await casaComLeitor(page, browser)

  await criarColecao(page, 'Livros', [['Autor']])
  await abrirFoto(page)
  await page
    .locator('#foto-arquivo')
    .setInputFiles(join(import.meta.dirname, 'fixtures/foto-200x100.png'))
  await page.locator('#foto-titulo').fill('Duna')
  await page.locator('#foto-destino').selectOption({ label: 'Livros' })
  await enviarFolha(page, 'Salvar cadastro')

  await leitor.goto('/colecoes')
  const main = leitor.getByRole('main')
  await expect(main.getByRole('link', { name: 'Livros', exact: true })).toBeVisible()
  await expect(main.getByText(/Você lê este espaço/)).toBeVisible()
  await expect(
    main.getByRole('button', { name: /Nova coleção|Cadastrar|Novo|Excluir|Editar/ }),
  ).toHaveCount(0)

  await abrirColecao(leitor, 'Livros')
  await expect(
    main.getByRole('button', { name: /Nova coleção|Cadastrar|Novo|Excluir|Editar|Lixeira/ }),
  ).toHaveCount(0)
  await acionarBotao(main.getByRole('button', { name: 'Mais ações de Livros' }))
  await expect(leitor.getByRole('menuitem')).toHaveText(['Exportar', 'Ver lixeira'])
  await leitor.keyboard.press('Escape')

  await leitor
    .getByRole('list', { name: 'Fotos recentes' })
    .getByRole('button', { name: 'Abrir Duna' })
    .press('Enter')
  const folha = leitor.getByRole('dialog', { name: 'Duna' })
  await expect(folha.getByText('Autor')).toBeVisible()
  await expect(folha.locator('input, select, textarea')).toHaveCount(0)
  await expect(folha.getByRole('button', { name: /Salvar|Relacionar|Remover/ })).toHaveCount(0)
  await fecharFolha(leitor)
  await leitor.context().close()
})

test('Casa: compra antiga reaberta e salva sem mudar nada mantém os saldos (LIFE-102)', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('casa'))
  await abrirCasa(page)
  await expect(page.getByRole('heading', { name: 'Comece por quem mora na casa' })).toBeVisible()
  const conferir = async (onde: string) => {
    for (const tema of ['light', 'dark'] as const) {
      await usarTema(page, tema)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(violations, `${onde} (${tema})`).toEqual([])
    }
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(sobra, `${onde}: rolagem lateral`).toBeLessThanOrEqual(0)
  }
  await conferir('Resumo vazio')

  await adicionarPessoas(page, ['Ana', 'Bruno', 'Carla'])
  await abrirNovaCompra(page)
  await preencherCompra(page, 'Mercado')
  await acionarBotao(page.getByRole('button', { name: 'Adicionar item' }))
  await page.locator('#casa-item-1-nome').fill('Vinho')
  await page.locator('#casa-item-1-preco').fill('7,01')
  await page.locator('#casa-item-1-qtd').fill('1,5')
  await page.getByLabel('Taxa de entrega').fill('2,50')
  await conferir('Itens')
  await irParaEtapa(page, 'Quem pagou')
  await page.getByRole('checkbox', { name: 'Mais de uma pessoa pagou' }).check()
  await page.getByLabel('Pago por Ana').fill('13,02')
  await page.getByLabel('Pago por Carla').fill('10,00')
  await conferir('Quem pagou')
  await irParaEtapa(page, 'Divisão')
  await page.locator('#casa-metodo').selectOption('Por peso')
  for (const [nome, peso] of [
    ['Ana', '1'],
    ['Bruno', '2'],
    ['Carla', '0,5'],
  ] as const)
    await page.getByLabel(`Peso de ${nome}`).fill(peso)
  await conferir('Divisão')
  // Voltar não perde o que foi preenchido.
  await acionarBotao(page.getByRole('button', { name: 'Voltar' }))
  await expect(page.getByLabel('Pago por Carla')).toHaveValue('10,00')
  await irParaEtapa(page, 'Revisão')
  await conferir('Revisão')
  await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
  await compraSalva(page)

  const saldos = page.getByRole('region', { name: 'Saldos e acertos' })
  await abrirAbaDaCasa(page, 'Acertos')
  await expect(saldos.getByText(/a receber/).first()).toBeVisible()
  const antes = await saldos.innerText()
  for (const aba of ['Resumo', 'Compras', 'Acertos', 'Pessoas']) {
    await abrirAbaDaCasa(page, aba)
    await conferir(aba)
  }

  const historico = await abrirHistorico(page)
  await acionarBotao(historico.getByRole('button', { name: 'Editar Mercado' }))
  await expect(page.locator('#casa-item-1-qtd')).toHaveValue('1,5')
  await irParaEtapa(page, 'Revisão')
  await acionarBotao(page.getByRole('button', { name: 'Salvar mudanças' }))
  await compraSalva(page)
  await abrirAbaDaCasa(page, 'Acertos')
  await expect(page).toHaveURL(/\?aba=acertos$/)
  await page.reload()
  await expect(saldos.getByText(/a receber/).first()).toBeVisible()
  expect(await saldos.innerText()).toBe(antes)
})

test('Casa: voltar do aparelho com a compra pela metade pergunta antes (LIFE-102)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('casa'))
  // Pelo + do app, para o voltar ter uma tela anterior no próprio app.
  await page.getByRole('button', { name: 'Criar', exact: true }).click()
  await page
    .getByRole('button', { name: 'Compra', exact: true })
    .or(page.getByRole('menuitem', { name: 'Compra', exact: true }))
    .click()
  await expect(page.getByText('Cadastre pelo menos uma pessoa')).toBeVisible()
  await expect(page.locator('#casa-nova-pessoa')).toBeFocused()
  await adicionarPessoas(page, ['Ana'])
  await abrirNovaCompra(page)
  await page.locator('#casa-compra-descricao').fill('Feira')
  await page.context().setOffline(true)
  await expect(page.getByText(/Sem internet: dá para preencher/)).toBeVisible()
  await page.context().setOffline(false)
  await page.goBack()
  await responder(page, 'Cancelar')
  await expect(page.locator('#casa-compra-descricao')).toHaveValue('Feira')
  await page.goBack()
  await responder(page, 'Descartar')
  await expect(page.locator('#casa-compra-descricao')).toHaveCount(0)
  await expect(page).toHaveURL(/\/casa/)
  await expect(page.getByRole('button', { name: 'Nova compra', exact: true })).toBeFocused()
})
