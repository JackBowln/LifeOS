import { createHash } from 'node:crypto'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  EMULATOR_ADMIN,
  abrirAbaDaCasa,
  abrirFormulario,
  accountDoc,
  acionarBotao,
  aviso,
  convidar,
  criarEspaco,
  enviarFolha,
  fecharFolha,
  irParaEtapa,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
} from './fixtures'

const BANCO = 'http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents'
const INVALIDO = 'Este link não vale mais.'

const lista = (page: Page): Locator => page.getByRole('region', { name: 'Lista de compras' })
const folhaDoLink = (page: Page): Locator => page.getByRole('dialog', { name: /^Link de / })
const caixa = (page: Page, nome: string): Locator =>
  page.getByRole('checkbox', { name: new RegExp(nome) })

async function abrirCasa(page: Page): Promise<void> {
  await page.goto('/casa')
  await expect(lista(page)).toBeVisible({ timeout: 15_000 })
}

async function adicionar(page: Page, ...itens: string[]): Promise<void> {
  for (const nome of itens) {
    await page.locator('#casa-item-nome').fill(nome)
    await page.locator('#casa-item-nome').press('Enter')
  }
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

async function abrirLink(page: Page): Promise<Locator> {
  await acionarBotao(lista(page).getByRole('button', { name: 'Compartilhar' }))
  await page.getByRole('menuitem', { name: 'Enviar link' }).press('Enter')
  await expect(folhaDoLink(page).getByText(/link ativo|Link ativo/)).toBeVisible({
    timeout: 15_000,
  })
  return folhaDoLink(page)
}

async function gerar(page: Page, botao = 'Gerar link'): Promise<string> {
  const folha = await abrirLink(page)
  await acionarBotao(folha.getByRole('button', { name: botao }))
  const campo = folha.getByLabel('Link da lista')
  await expect(campo).toHaveValue(/\/lista#[A-Za-z0-9_-]{43}$/, { timeout: 15_000 })
  return campo.inputValue()
}

/** Outro navegador, sem conta nenhuma. */
async function visitar(browser: Browser, link: string): Promise<Page> {
  const visita = await (await browser.newContext()).newPage()
  await visita.emulateMedia({ reducedMotion: 'reduce' })
  await visita.goto(link)
  return visita
}

async function recusado(visita: Page): Promise<void> {
  await visita.reload()
  await expect(visita.getByRole('alert')).toHaveText(INVALIDO, { timeout: 15_000 })
  await expect(visita.getByRole('checkbox')).toHaveCount(0)
}

async function acessivel(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

test.describe('Lista de compras por link (LIFE-122)', () => {
  test.setTimeout(90_000)
  let email = ''
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('link')
    await signUpAndEnter(page, email)
    await abrirCasa(page)
  })

  test('sem conta, vê e marca só aquela lista, e as marcas chegam aos dois lados', async ({
    page,
    browser,
  }) => {
    await page.locator('#casa-item-qtd').fill('2 kg')
    await adicionar(page, 'Arroz', 'Leite')
    const nova = await abrirFormulario(page, 'Nova lista')
    await nova.getByLabel('Nome da lista').fill('Farmácia')
    await enviarFolha(page, 'Criar lista')
    await adicionar(page, 'Dipirona')
    await acionarBotao(lista(page).getByRole('button', { name: 'Compras', exact: true }))

    await page.evaluate(() => {
      const enviados: string[] = []
      Object.assign(window, { enviados })
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async ({ text }: { text: string }) => void enviados.push(text),
      })
    })
    const link = await gerar(page)
    await acessivel(page)
    await acionarBotao(folhaDoLink(page).getByRole('button', { name: 'Enviar link' }))
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { enviados: string[] }).enviados))
      .toEqual([`Lista de compras: Compras\n${link}`])
    await fecharFolha(page)

    const visita = await visitar(browser, link)
    await expect(visita.getByRole('heading', { level: 1 })).toHaveText('Compras')
    await expect(visita.getByRole('listitem')).toHaveText([/Arroz\s+\(2 kg\)/, 'Leite'])
    await expect(visita.getByText('Dipirona')).toHaveCount(0)
    await expect(visita.getByRole('textbox')).toHaveCount(0)
    for (const tema of ['light', 'dark'] as const) {
      await usarTema(visita, tema)
      await acessivel(visita)
    }

    // Três toques seguidos: vale o último.
    for (let n = 0; n < 3; n++) await caixa(visita, 'Arroz').click()
    await expect(visita.getByText('1 de 2 comprados')).toBeVisible()
    await expect(caixa(page, 'Arroz')).toBeChecked({ timeout: 15_000 })
    await caixa(page, 'Leite').check()
    // Sem tocar em nada: a consulta periódica traz a mudança.
    await expect(caixa(visita, 'Leite')).toBeChecked({ timeout: 20_000 })
    await caixa(visita, 'Arroz').uncheck()
    await expect(caixa(page, 'Arroz')).not.toBeChecked({ timeout: 15_000 })

    // Removido pelo morador antes de a página saber: o item sai, e nada volta para a lista.
    await visita.route('**/readSharedList', () => {})
    await acionarBotao(lista(page).getByRole('button', { name: 'Remover Arroz da lista' }))
    await expect(caixa(page, 'Arroz')).toHaveCount(0)
    await adicionar(page)
    await caixa(visita, 'Arroz').click()
    await expect(visita.getByRole('alert')).toHaveText('Este item saiu da lista.')
    await expect(caixa(visita, 'Arroz')).toHaveCount(0)
    await expect(caixa(page, 'Arroz')).toHaveCount(0)
    await visita.context().close()
  })

  test('sem conexão, a marca volta atrás com aviso', async ({ page, browser }) => {
    await adicionar(page, 'Arroz')
    const visita = await visitar(browser, await gerar(page))
    await expect(caixa(visita, 'Arroz')).toBeVisible()
    await visita.route('**/markSharedItem', (route) => route.abort())
    await caixa(visita, 'Arroz').click()
    await expect(visita.getByRole('alert')).toContainText('Não houve resposta do servidor.')
    await expect(caixa(visita, 'Arroz')).not.toBeChecked()
    await visita.context().close()
  })

  test('para de valer ao gerar outro, desligar, vencer ou perder a permissão', async ({
    page,
    browser,
  }) => {
    await adicionar(page, 'Arroz')
    const primeiro = await gerar(page)
    const visita = await visitar(browser, primeiro)
    await expect(caixa(visita, 'Arroz')).toBeVisible()
    await fecharFolha(page)

    const segundo = await gerar(page, 'Gerar novo link')
    await recusado(visita)
    // Na mesma aba: só muda o que vem depois do #.
    await visita.goto(segundo)
    await expect(caixa(visita, 'Arroz')).toBeVisible()
    await acionarBotao(folhaDoLink(page).getByRole('button', { name: 'Desligar link' }))
    await expect(folhaDoLink(page).getByText('Nenhum link ativo.')).toBeVisible()
    await recusado(visita)
    await fecharFolha(page)

    const terceiro = await gerar(page)
    await visita.goto('/entrar')
    await visita.goto(terceiro)
    await expect(caixa(visita, 'Arroz')).toBeVisible()
    const mudar = async (caminho: string, campo: string, valor: string) => {
      const resposta = await page.request.patch(
        `${BANCO}/${caminho}?updateMask.fieldPaths=${campo}&currentDocument.exists=true`,
        { headers: EMULATOR_ADMIN, data: { fields: { [campo]: { stringValue: valor } } } },
      )
      expect(resposta.ok()).toBe(true)
    }
    const uid = (await accountDoc(page, email, '')).split('/').at(-2)!
    const membro = `workspaces/personal-${uid}/members/${uid}`
    await mudar(membro, 'role', 'viewer')
    await recusado(visita)
    await mudar(membro, 'role', 'owner')
    await visita.reload()
    await expect(caixa(visita, 'Arroz')).toBeVisible()
    const hash = createHash('sha256').update(terceiro.split('#')[1]!).digest('hex')
    await mudar(`casaListLinks/${hash}`, 'expiresAt', '2026-01-01T00:00:00.000Z')
    await recusado(visita)

    // Sem token ou com um que nunca existiu, a mesma resposta.
    for (const fim of ['', '#torto', `#${'a'.repeat(43)}`]) {
      await visita.goto('/entrar')
      await visita.goto(`/lista${fim}`)
      await expect(visita.getByRole('alert')).toHaveText(INVALIDO, { timeout: 15_000 })
    }
    await acessivel(visita)
    await visita.context().close()
  })

  test('concluir a compra desliga o link, mesmo com itens que faltaram', async ({
    page,
    browser,
  }) => {
    await abrirAbaDaCasa(page, 'Pessoas')
    await page.locator('#casa-nova-pessoa').fill('Ana')
    await acionarBotao(page.getByRole('button', { name: 'Adicionar pessoa' }))
    await expect(page.getByText('Ana foi adicionada.')).toBeVisible()
    await abrirAbaDaCasa(page, 'Resumo')
    await adicionar(page, 'Arroz', 'Leite')
    const link = await gerar(page)
    await fecharFolha(page)
    const visita = await visitar(browser, link)
    await caixa(visita, 'Arroz').check()
    await expect(caixa(page, 'Arroz')).toBeChecked({ timeout: 15_000 })
    await acionarBotao(page.getByRole('button', { name: 'Concluir compra' }))
    await page.getByLabel('Total da nota').fill('10,00')
    await irParaEtapa(page, 'Revisão')
    await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
    await expect(page.getByText('Compra registrada.')).toBeVisible({ timeout: 15_000 })
    await recusado(visita)
    await visita.context().close()
  })

  test('leitor compartilha o texto, mas não tem link', async ({ page, browser }) => {
    await criarEspaco(page, 'Família')
    await abrirCasa(page)
    await adicionar(page, 'Arroz')
    const leitor = await (await browser.newContext()).newPage()
    await convidar(page, leitor, 'viewer')
    await abrirCasa(leitor)
    await expect(lista(leitor).getByText('Arroz')).toBeVisible({ timeout: 15_000 })
    await leitor.evaluate(() =>
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} }),
    )
    await acionarBotao(lista(leitor).getByRole('button', { name: 'Compartilhar' }))
    await expect(leitor.getByRole('menuitem')).toHaveCount(0)
    await expect(aviso(leitor)).toHaveCount(0)
    await leitor.context().close()
  })
})
