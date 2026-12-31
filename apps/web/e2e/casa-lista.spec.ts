import { expect, test, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  EMULATOR_ADMIN,
  TEST_PASSWORD,
  abrirAbaDaCasa,
  abrirFormulario,
  accountDoc,
  acaoDe,
  acionarBotao,
  aviso,
  enviarFolha,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

const GRAVACAO = /documents:commit/
const lista = (page: Page): Locator => page.getByRole('region', { name: 'Lista de compras' })
const item = (page: Page, nome: string): Locator =>
  lista(page).getByRole('checkbox', { name: new RegExp(nome) })
const nomes = (page: Page): Locator => lista(page).getByRole('listitem').locator('label')

async function abrirCasa(page: Page): Promise<void> {
  await page.goto('/casa')
  await expect(page.getByText('Carregando a Casa…')).toBeHidden()
  await expect(lista(page)).toBeVisible()
}

/** Digita e envia com Enter, sem esperar nada: é assim que se monta uma lista. */
async function adicionar(page: Page, ...itens: string[]): Promise<void> {
  const campo = page.locator('#casa-item-nome')
  for (const nome of itens) {
    await campo.fill(nome)
    await campo.press('Enter')
    await expect(campo).toHaveValue('')
    await expect(campo).toBeFocused()
  }
}

/** Com internet a faixa não aparece: a fila vazia é o sinal de que a conta recebeu tudo. */
async function tudoEnviado(page: Page): Promise<void> {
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

async function criarLista(page: Page, nome: string): Promise<void> {
  const folha = await abrirFormulario(page, 'Nova lista')
  await folha.getByLabel('Nome da lista').fill(nome)
  await enviarFolha(page, 'Criar lista')
  await expect(lista(page).getByRole('button', { name: nome, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
}

async function acessivel(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
}

test.describe('Listas de compras (LIFE-120)', () => {
  let email = ''
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('lista')
    await signUpAndEnter(page, email)
    await abrirCasa(page)
  })

  test('itens aparecem antes de o servidor responder, e a linha inteira marca', async ({
    page,
  }) => {
    let liberar = () => {}
    const liberado = new Promise<void>((resolve) => (liberar = resolve))
    await page.route(GRAVACAO, async (route) => {
      await liberado
      await route.continue()
    })
    // No celular, o botão desce de linha em vez de espremer o campo.
    expect((await page.locator('#casa-item-nome').boundingBox())!.width).toBeGreaterThanOrEqual(150)
    await page.locator('#casa-item-qtd').fill('2 kg')
    await adicionar(page, 'Arroz', 'Leite', 'Pão')
    await expect(nomes(page)).toHaveText([/Arroz\s+\(2 kg\)/, 'Leite', 'Pão'])

    // Toque no canto da linha, longe da caixa.
    const linha = nomes(page).first()
    const area = (await linha.boundingBox())!
    expect(area.height).toBeGreaterThanOrEqual(44)
    await linha.click({ position: { x: area.width - 4, y: area.height / 2 } })
    await expect(item(page, 'Arroz')).toBeChecked()
    await expect(lista(page).getByText('1 de 3 comprados')).toBeVisible()
    await expect(nomes(page)).toHaveText(['Leite', 'Pão', /Arroz/])
    // Três toques seguidos no mesmo item: vale o último.
    await item(page, 'Leite').click()
    await item(page, 'Leite').click()
    await item(page, 'Leite').click()
    liberar()
    await tudoEnviado(page)
    await expect(lista(page).getByText('2 de 3 comprados')).toBeVisible()
    await page.reload()
    await expect(item(page, 'Leite')).toBeChecked()
    await expect(item(page, 'Arroz')).toBeChecked()
    await expect(item(page, 'Pão')).not.toBeChecked()

    await acionarBotao(lista(page).getByRole('button', { name: 'Remover Pão da lista' }))
    await expect(item(page, 'Pão')).toHaveCount(0)
    await acionarBotao(aviso(page).getByRole('button', { name: 'Desfazer' }))
    await expect(item(page, 'Pão')).toBeVisible()
    await tudoEnviado(page)
    await page.reload()
    await expect(nomes(page)).toHaveCount(3)
    await acessivel(page)
  })

  test('várias listas: criar, renomear, remover com Desfazer e escolher no cardápio', async ({
    page,
  }) => {
    await adicionar(page, 'Alho')
    await criarLista(page, 'Farmácia')
    await expect(lista(page).getByText('A lista está vazia.')).toBeVisible()
    await adicionar(page, 'Dipirona')
    await expect(nomes(page)).toHaveText(['Dipirona'])
    await acessivel(page)

    // A lista aberta fica no endereço, também ao passar por outra aba.
    await tudoEnviado(page)
    await page.reload()
    await expect(nomes(page)).toHaveText(['Dipirona'])
    await abrirAbaDaCasa(page, 'Estoque')
    await abrirAbaDaCasa(page, 'Resumo')
    await expect(nomes(page)).toHaveText(['Dipirona'])

    await acaoDe(page, 'Farmácia', 'Renomear lista')
    await page.getByLabel('Nome da lista').fill('Drogaria')
    await enviarFolha(page, 'Salvar nome')
    await expect(lista(page).getByRole('button', { name: 'Drogaria', exact: true })).toBeVisible()

    // O que já estava na lista fixa continua lá, também com outro nome.
    await acionarBotao(lista(page).getByRole('button', { name: 'Compras', exact: true }))
    await expect(nomes(page)).toHaveText(['Alho'])
    await acionarBotao(page.getByRole('button', { name: 'Mais ações de Compras', exact: true }))
    await expect(page.getByRole('menuitem')).toHaveText(['Renomear lista'])
    await page.getByRole('menuitem', { name: 'Renomear lista' }).press('Enter')
    await page.getByLabel('Nome da lista').fill('Mercado')
    await enviarFolha(page, 'Salvar nome')
    await expect(lista(page).getByRole('button', { name: 'Mercado', exact: true })).toBeVisible()
    await expect(nomes(page)).toHaveText(['Alho'])

    // Alho já está no Mercado, mas falta na Drogaria.
    await abrirAbaDaCasa(page, 'Cardápio')
    await page.getByLabel('Prato de Segunda-feira').fill('Sopa')
    await page.getByLabel('Ingredientes').fill('Alho')
    await acionarBotao(page.getByRole('button', { name: 'Salvar cardápio' }))
    await acionarBotao(page.getByRole('button', { name: 'Escolher itens para a lista' }))
    const revisao = page.getByRole('region', { name: 'Itens para a lista de compras' })
    await expect(revisao.getByRole('checkbox', { name: /Alho/ })).toBeDisabled()
    await revisao.getByLabel('Lista', { exact: true }).selectOption('Drogaria')
    await expect(revisao.getByRole('checkbox', { name: /Alho/ })).toBeChecked()
    await acionarBotao(revisao.getByRole('button', { name: 'Pôr na lista' }))
    await expect(page.getByText('1 item entrou na lista de compras.')).toBeVisible()
    await abrirAbaDaCasa(page, 'Resumo')
    await expect(nomes(page)).toHaveText(['Alho'])
    await acionarBotao(lista(page).getByRole('button', { name: 'Drogaria', exact: true }))
    await expect(nomes(page)).toHaveText(['Dipirona', 'Alho'])

    await acaoDe(page, 'Drogaria', 'Remover lista')
    await expect(aviso(page)).toContainText('A lista Drogaria foi removida.')
    await expect(lista(page).getByRole('button', { name: 'Drogaria', exact: true })).toHaveCount(0)
    await acionarBotao(aviso(page).getByRole('button', { name: 'Desfazer' }))
    await acionarBotao(lista(page).getByRole('button', { name: 'Drogaria', exact: true }))
    await expect(nomes(page)).toHaveText(['Dipirona', 'Alho'])
  })

  test('compartilhar envia o texto, ou copia quando o aparelho não tem o menu', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const enviados: string[] = []
      Object.assign(window, { enviados })
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async ({ text }: { text: string }) => {
          enviados.push(text)
          if (enviados.length === 2) throw new DOMException('cancelado', 'AbortError')
        },
      })
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text: string) => void enviados.push(`copiado: ${text}`) },
      })
    })
    await page.locator('#casa-item-qtd').fill('2 kg')
    await adicionar(page, 'Arroz', 'Leite')
    await item(page, 'Leite').check()
    const texto = 'Compras\n\nFalta comprar:\n• Arroz (2 kg)\n\nJá comprado:\n• Leite'
    const enviados = () =>
      page.evaluate(() => (window as unknown as { enviados: string[] }).enviados)
    const compartilhar = async () => {
      await acionarBotao(lista(page).getByRole('button', { name: 'Compartilhar' }))
      await page.getByRole('menuitem', { name: 'Enviar texto' }).press('Enter')
    }
    await compartilhar()
    await expect.poll(enviados).toEqual([texto])
    // O WhatsApp abre em outra aba, com a lista escrita. Aqui o endereço é interceptado: nada sai.
    await page.context().route('https://wa.me/**', (route) => route.fulfill({ body: 'WhatsApp' }))
    const aberta = page.waitForEvent('popup')
    await acionarBotao(lista(page).getByRole('button', { name: 'Compartilhar' }))
    await page.getByRole('menuitem', { name: 'WhatsApp' }).press('Enter')
    const conversa = await aberta
    await conversa.waitForURL('https://wa.me/**')
    expect(new URL(conversa.url()).searchParams.get('text')).toBe(
      '*Compras*\n\n*Falta comprar*\n- Arroz (2 kg)\n\n*Já comprado*\n- ~Leite~',
    )
    await conversa.close()
    // Desistir no menu do aparelho não é erro.
    await compartilhar()
    await expect.poll(enviados).toHaveLength(2)
    await expect(aviso(page)).toHaveCount(0)
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }),
    )
    await compartilhar()
    await expect(aviso(page)).toContainText('Lista copiada.')
    expect((await enviados()).at(-1)).toBe(`copiado: ${texto}`)
  })

  test('sem internet tudo funciona e chega depois; vale a última marcação', async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000)
    await adicionar(page, 'Arroz', 'Leite')
    await tudoEnviado(page)
    const outro = await (await browser.newContext()).newPage()
    await outro.goto('/entrar')
    await outro.getByLabel('E-mail').fill(email)
    await outro.getByLabel('Senha').fill(TEST_PASSWORD)
    await outro.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(outro).toHaveURL(/\/hoje$/)
    await abrirCasa(outro)
    await expect(nomes(outro)).toHaveText(['Arroz', 'Leite'])

    await page.context().setOffline(true)
    await adicionar(page, 'Pão')
    await item(page, 'Pão').check()
    await item(page, 'Arroz').check()
    await expect(lista(page).getByText('2 de 3 comprados')).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'Conexão e envio' })).toContainText(
      '2 alterações esperam o envio.',
    )
    // O mesmo item muda duas vezes na conta enquanto isso; Leite é removido.
    await item(outro, 'Arroz').check()
    await tudoEnviado(outro)
    await item(outro, 'Arroz').uncheck()
    await acionarBotao(lista(outro).getByRole('button', { name: 'Remover Leite da lista' }))
    await tudoEnviado(outro)
    await item(page, 'Leite').check()

    await page.context().setOffline(false)
    await tudoEnviado(page)
    await expect(page.getByText(/precisa de decisão/)).toHaveCount(0)
    for (const aparelho of [page, outro]) {
      await expect(nomes(aparelho)).toHaveText(['Arroz', 'Pão'], { timeout: 15_000 })
      await expect(item(aparelho, 'Arroz')).toBeChecked()
      await expect(item(aparelho, 'Pão')).toBeChecked()
    }
    await outro.context().close()
  })

  test('gravação recusada: o item sai da lista e o aviso diz qual foi', async ({ page }) => {
    // Recusa de verdade: as regras leem o papel deste documento, e a tela ainda não sabe da mudança.
    const uid = (await accountDoc(page, email, '')).split('/').at(-2)!
    const membro = `http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents/workspaces/personal-${uid}/members/${uid}`
    const papel = async (role: string) => {
      const resposta = await page.request.patch(`${membro}?updateMask.fieldPaths=role`, {
        headers: EMULATOR_ADMIN,
        data: { fields: { role: { stringValue: role } } },
      })
      expect(resposta.ok()).toBe(true)
    }
    await papel('viewer')
    await adicionar(page, 'Arroz')
    await expect(aviso(page)).toContainText('Item da lista: Arroz não foi gravado.')
    await expect(item(page, 'Arroz')).toHaveCount(0)
    // O que foi digitado não se perde: dá para enviar de novo.
    await papel('owner')
    await acionarBotao(page.getByRole('button', { name: 'Ver e decidir' }))
    await acionarBotao(page.getByRole('button', { name: 'Tentar de novo' }))
    await expect(item(page, 'Arroz')).toBeVisible()
    await tudoEnviado(page)
  })
})
