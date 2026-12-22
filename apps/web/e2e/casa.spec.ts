import { expect, test, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { acionarBotao, signUpAndEnter, uniqueEmail } from './fixtures'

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

async function adicionarPessoas(page: Page, nomes: string[]): Promise<void> {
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

async function abrirNovaCompra(page: Page): Promise<void> {
  await acionarBotao(page.getByRole('tab', { name: 'Compras' }))
  await acionarBotao(page.getByRole('tab', { name: 'Nova compra' }))
}

async function abrirHistorico(page: Page): Promise<Locator> {
  await acionarBotao(page.getByRole('tab', { name: 'Acertos' }))
  await acionarBotao(page.getByRole('tab', { name: 'Histórico' }))
  return page.getByRole('region', { name: 'Histórico' })
}

test.describe('Casa: pessoas, lista e divisão', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('casa'))
    await page.goto('/casa')
    // A tela só aceita escrita depois que o espaço ativo carrega: espera o título e depois o aviso sumir.
    await expect(page.getByRole('heading', { name: 'Casa', level: 1 })).toBeVisible()
    await expect(page.getByText('Carregando a Casa…')).toBeHidden()
  })

  test('compra de 10,00 dividida igualmente gera saldos e um acerto que zera a dívida', async ({
    page,
  }) => {
    for (const nome of ['Ana', 'Bruno', 'Carla']) {
      await page.locator('#casa-nova-pessoa').fill(nome)
      await acionarBotao(page.getByRole('button', { name: 'Adicionar pessoa' }))
      await expect(page.getByText(`${nome} foi adicionada.`)).toBeVisible()
    }

    await acionarBotao(page.getByRole('tab', { name: 'Compras' }))
    await acionarBotao(page.getByRole('tab', { name: 'Nova compra' }))
    await page.locator('#casa-compra-descricao').fill('Mercado')
    await page.locator('#casa-item-0-nome').fill('Cesta')
    await page.locator('#casa-item-0-preco').fill('10,00')
    await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
    await expect(page.getByText('Compra registrada.')).toBeVisible()

    // 1000 centavos entre três: Ana (primeira da lista) leva o centavo extra.
    await acionarBotao(page.getByRole('tab', { name: 'Acertos' }))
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
    await acionarBotao(page.getByRole('tab', { name: 'Compras' }))
    await page.locator('#casa-item-nome').fill('Arroz')
    await page.locator('#casa-item-qtd').fill('2 kg')
    await acionarBotao(page.getByRole('button', { name: 'Adicionar à lista' }))
    await expect(page.getByText('Arroz', { exact: false })).toBeVisible()

    await acionarBotao(page.getByRole('button', { name: 'Marcar Arroz como comprado' }))
    await expect(page.getByRole('button', { name: 'Voltar Arroz para a lista' })).toBeVisible()

    await acionarBotao(page.getByRole('button', { name: 'Remover Arroz da lista' }))
    await expect(page.getByText('A lista está vazia.')).toBeVisible()
  })
  test('leitura de recibo só fica liberada com foto e autorização', async ({ page }) => {
    await page.locator('#casa-nova-pessoa').fill('Ana')
    await acionarBotao(page.getByRole('button', { name: 'Adicionar pessoa' }))
    await expect(page.getByText('Ana foi adicionada.')).toBeVisible()
    await acionarBotao(page.getByRole('tab', { name: 'Compras' }))
    await acionarBotao(page.getByRole('tab', { name: 'Nova compra' }))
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
    await cliqueDuplo(registrar)
    await expect(page.getByText('Compra registrada.')).toBeVisible()
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('')

    const envios = await perderPrimeiraResposta(page, 'saveCasaPurchase')
    await preencherCompra(page, 'Resposta perdida')
    await acionarBotao(registrar)
    await expect(page.getByRole('alert')).toBeVisible()
    await acionarBotao(registrar)
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('')
    expect(envios()).toBe(2)

    // Compra igual e intencional, feita depois da confirmação, continua valendo.
    await preencherCompra(page, 'Resposta perdida')
    await acionarBotao(registrar)
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('')

    const historico = await abrirHistorico(page)
    await expect(historico.getByText(/Resposta perdida/)).toHaveCount(2)
    await expect(historico.getByText(/Clique duplo/)).toHaveCount(1)
  })

  test('compra alterada após resposta perdida avisa em vez de descartar (LIFE-75)', async ({
    page,
  }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    const registrar = page.getByRole('button', { name: 'Registrar compra' })
    await perderPrimeiraResposta(page, 'saveCasaPurchase')
    await preencherCompra(page, 'Mercado')
    await acionarBotao(registrar)
    await expect(page.getByRole('alert')).toBeVisible()

    await page.locator('#casa-compra-descricao').fill('Farmácia')
    await acionarBotao(registrar)
    await expect(page.getByRole('alert')).toContainText('já foi registrada')
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('Farmácia')

    await acionarBotao(registrar)
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('')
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
      await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
      await expect(page.locator('#casa-compra-descricao')).toHaveValue('')
      await acionarBotao(page.getByRole('tab', { name: 'Acertos' }))
      await cliqueDuplo(acerto)
      await expect(page.getByText('em dia')).toHaveCount(2)
      const historico = await abrirHistorico(page)
      await expect(historico.getByText(/acerto: Bruno pagou a Ana/)).toHaveCount(vez)
    }
  })

  test('acerto: tentar de novo após resposta perdida não duplica (LIFE-75)', async ({ page }) => {
    await adicionarPessoas(page, ['Ana', 'Bruno'])
    await abrirNovaCompra(page)
    await preencherCompra(page, 'Mercado')
    await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('')
    await acionarBotao(page.getByRole('tab', { name: 'Acertos' }))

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

  test('recibo lido preenche itens editáveis e só grava ao registrar (LIFE-11)', async ({
    page,
  }) => {
    // Resposta simulada: o Cloud Vision não roda nos emuladores.
    await page.route('**/readReceipt', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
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
        : route.continue(),
    )
    await adicionarPessoas(page, ['Ana'])
    await abrirNovaCompra(page)
    await page
      .locator('#casa-recibo-arquivo')
      .setInputFiles({ name: 'recibo.png', mimeType: 'image/png', buffer: Buffer.from('x') })
    await page.getByLabel('Autorizo enviar esta foto para leitura').check()
    await acionarBotao(page.getByRole('button', { name: 'Ler recibo' }))
    await expect(page.locator('#casa-item-0-nome')).toHaveValue('ARROZ')
    await expect(page.locator('#casa-item-0-preco')).toHaveValue('2,50')

    let historico = await abrirHistorico(page)
    await expect(historico.getByText('Nada registrado ainda.')).toBeVisible()

    await abrirNovaCompra(page)
    await page.locator('#casa-compra-descricao').fill('Recibo')
    await page.locator('#casa-item-0-preco').fill('3,00')
    await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
    await expect(page.locator('#casa-compra-descricao')).toHaveValue('')
    historico = await abrirHistorico(page)
    await expect(historico.getByText(/3,00/)).toHaveCount(1)
  })
})
