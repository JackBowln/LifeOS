import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { acionarBotao, signUpAndEnter, uniqueEmail } from './fixtures'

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
})
