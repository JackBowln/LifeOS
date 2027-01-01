import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { AssistantOverview, AssistantReply, AssistantTurn } from '@lifeos/contracts'
import {
  acionarBotao,
  convidar,
  criarEspaco,
  criarTarefa,
  mockFunction,
  responder,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
} from './fixtures'

/**
 * Sem orçamento no emulador, nenhuma pergunta sai: as respostas do provedor são exemplos no formato
 * do contrato. Ligar, autorizar espaço e ler o resumo usam as funções de verdade.
 */
const PRIMEIRA_CHAMADA = { timeout: 20_000 }

const turno = (id: string, extra: Partial<AssistantTurn> = {}): AssistantTurn => ({
  id,
  at: '2026-12-29T10:00:00.000Z',
  question: 'Pergunta',
  answer: 'Resposta de exemplo.',
  origin: 'unsourced',
  sources: [],
  workspaceIds: [],
  incomplete: false,
  capture: null,
  ...extra,
})

/** Resumo real, como se o orçamento estivesse definido, com o que o teste trocar. */
async function comOrcamento(page: Page, trocar: () => Partial<AssistantOverview> = () => ({})) {
  const visto: { resumo: AssistantOverview | null } = { resumo: null }
  await page.route('**/assistantOverview', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.continue()
    const response = await route.fetch()
    const { result } = (await response.json()) as { result: AssistantOverview }
    visto.resumo = result
    await route.fulfill({ response, json: { result: { ...result, available: true, ...trocar() } } })
  })
  return visto
}

async function ligar(page: Page, significado = false): Promise<void> {
  await page.goto('/assistente')
  const botao = page.getByRole('button', { name: 'Ligar o assistente' })
  await expect(botao).toBeVisible(PRIMEIRA_CHAMADA)
  if (significado) await page.getByRole('checkbox', { name: 'Busca por significado' }).check()
  await acionarBotao(botao)
  await expect(page.getByLabel('Sua pergunta')).toBeVisible(PRIMEIRA_CHAMADA)
}

async function perguntar(page: Page, texto: string): Promise<void> {
  await page.getByLabel('Sua pergunta').fill(texto)
  await acionarBotao(page.getByRole('button', { name: 'Perguntar', exact: true }))
}

async function semViolacoes(page: Page, nome: string): Promise<void> {
  for (const tema of ['light', 'dark'] as const) {
    await usarTema(page, tema)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações em ${nome}, tema ${tema}`).toEqual([])
    await page.screenshot({ path: test.info().outputPath(`${nome}-${tema}.png`), fullPage: true })
  }
}

test.describe('Assistente (LIFE-49)', () => {
  // Um pedido ainda em andamento no fim do teste não é falha.
  test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }))

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
  })

  test('sem orçamento no servidor, fica desativado', async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('assistente'))
    await page.goto('/assistente')
    await expect(page.getByText('O assistente está desativado')).toBeVisible(PRIMEIRA_CHAMADA)
    await expect(page.getByRole('button', { name: 'Ligar o assistente' })).toHaveCount(0)
    await expect(page.getByLabel('Sua pergunta')).toHaveCount(0)
  })

  test('responde com as fontes, propõe captura e guarda a conversa', async ({ page }) => {
    test.slow()
    await signUpAndEnter(page, uniqueEmail('assistente'))
    await criarTarefa(page, 'Vacinar o gato')
    let conversas: AssistantOverview['conversations'] = []
    const visto = await comOrcamento(page, () => ({ conversations: conversas }))
    await ligar(page)
    await semViolacoes(page, 'ligado')
    const workspaceId = visto.resumo!.spaces[0]!.id

    const recebidas: unknown[] = []
    const pedidos = [
      turno('t1', {
        question: 'Quando vacino o gato?',
        answer: 'Dia 10 [1]. <b>Sem HTML</b>',
        origin: 'records',
        workspaceIds: [workspaceId],
        sources: [
          { kind: 'tasks', id: 'x', workspaceId, collectionId: null, title: 'Vacinar o gato' },
          { kind: 'notes', id: 'y', workspaceId: 'fora', collectionId: null, title: 'De fora' },
        ],
      }),
      turno('t2', {
        question: 'Anote comprar ração',
        answer: 'Propus um item.',
        capture: { text: 'Comprar ração', status: 'pending' },
      }),
    ]
    await mockFunction(page, 'askAssistant', async (data): Promise<AssistantReply> => {
      const turn = pedidos[recebidas.push(data) - 1]!
      conversas = [{ id: 'c1', title: 'Quando vacino o gato?', updatedAt: turn.at }]
      return { conversationId: 'c1', title: 'Quando vacino o gato?', turn }
    })
    const resolvidas: unknown[] = []
    await mockFunction(page, 'resolveAssistantCapture', async (data) => {
      resolvidas.push(data)
      return { ...pedidos[1], capture: { text: 'Comprar ração', status: 'created' } }
    })

    await perguntar(page, 'Quando vacino o gato?')
    await expect(page.getByText('Dia 10 [1]. <b>Sem HTML</b>')).toBeVisible()
    const fontes = page.getByRole('list', { name: 'Registros de origem' })
    await expect(fontes.getByRole('listitem')).toHaveCount(2)
    await expect(fontes.getByRole('link')).toHaveCount(1)
    await expect(fontes).toContainText('espaço que você deixou')

    // Enter envia; Shift+Enter quebra a linha.
    const campo = page.getByLabel('Sua pergunta')
    await expect(campo).toHaveValue('')
    await campo.fill('Anote')
    await campo.press('Shift+Enter')
    await campo.pressSequentially('comprar ração')
    await campo.press('Enter')
    const proposta = page.getByRole('group', { name: 'Captura proposta' })
    await expect(proposta).toContainText('Comprar ração')
    expect(recebidas).toMatchObject([
      { conversationId: null, question: 'Quando vacino o gato?' },
      { conversationId: 'c1', question: 'Anote\ncomprar ração' },
    ])
    expect(resolvidas).toEqual([])
    await semViolacoes(page, 'conversa')
    await acionarBotao(proposta.getByRole('button', { name: 'Criar item' }))
    await expect(proposta).toContainText('Item criado.')
    expect(resolvidas).toEqual([{ conversationId: 'c1', turnId: 't2', accept: true }])

    await acionarBotao(page.getByRole('button', { name: 'Nova conversa' }))
    await expect(proposta).toHaveCount(0)
    await mockFunction(page, 'assistantConversation', async () => ({
      title: 'Quando vacino o gato?',
      createdAt: pedidos[0]!.at,
      updatedAt: pedidos[0]!.at,
      turns: pedidos,
    }))
    await acionarBotao(page.getByRole('button', { name: 'Abrir Quando vacino o gato?' }))
    await expect(page.getByText('Propus um item.')).toBeVisible()

    const apagadas: unknown[] = []
    await mockFunction(page, 'deleteAssistantConversation', async (data) => {
      apagadas.push(data)
      conversas = []
      return { deleted: true }
    })
    await acionarBotao(page.getByRole('button', { name: 'Apagar Quando vacino o gato?' }))
    await responder(page, 'Apagar conversa')
    await expect(page.getByRole('heading', { name: 'Conversas guardadas' })).toHaveCount(0)
    await expect(page.getByText('Propus um item.')).toHaveCount(0)
    expect(apagadas).toEqual([{ id: 'c1' }])
  })

  test('avisa quando não encontra, quando falha e quando chega aos limites', async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('assistente'))
    let uso = { questionsToday: 0, monthReached: false }
    await comOrcamento(page, () => ({ usage: uso }))
    await ligar(page)
    await mockFunction(page, 'askAssistant', async () => {
      uso = { questionsToday: 1, monthReached: false }
      return {
        conversationId: 'c1',
        title: 'Dentista',
        turn: turno('t1', { origin: 'not_found', answer: 'Não encontrei nada sobre isso.' }),
      }
    })
    await perguntar(page, 'Dentista')
    await expect(page.getByText('Não encontrei nada sobre isso.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'De onde veio' })).toHaveCount(0)

    await expect(page.getByText('1 de 30 usos hoje.')).toBeVisible()

    await page.unroute('**/askAssistant')
    await page.route('**/askAssistant', (route) => {
      uso = { questionsToday: 30, monthReached: false }
      return route.fulfill({
        status: 400,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: {
          error: {
            status: 'FAILED_PRECONDITION',
            message: 'O serviço de IA não respondeu.',
            details: { code: 'assistant.unavailable' },
          },
        },
      })
    })
    // Sem o preflight, o navegador barraria a resposta antes de a tela ver o erro.
    await page.route('**/askAssistant', (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({
            status: 204,
            headers: {
              'access-control-allow-origin': '*',
              'access-control-allow-headers': '*',
              'access-control-allow-methods': 'POST',
            },
          })
        : route.fallback(),
    )
    await perguntar(page, 'De novo')
    await expect(page.getByRole('alert')).toHaveText('O serviço de IA não respondeu.')
    // A pergunta que falhou continua no campo.
    await expect(page.getByLabel('Sua pergunta')).toHaveValue('De novo')
    await expect(page.getByText('Você já usou as 30 perguntas de hoje.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Perguntar', exact: true })).toBeDisabled()

    uso = { questionsToday: 1, monthReached: true }
    await page.reload()
    await expect(page.getByText('limite de gasto do mês para todo o app')).toBeVisible(
      PRIMEIRA_CHAMADA,
    )
  })

  test('busca por significado só aparece para quem a liga', async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('assistente'))
    const visto = await comOrcamento(page)
    await ligar(page)
    const buscar = page.getByRole('button', { name: 'Buscar por significado' })
    await expect(buscar).toHaveCount(0)
    const opcao = page.getByRole('checkbox', { name: 'Busca por significado' })
    await opcao.check()
    await expect(buscar).toBeVisible(PRIMEIRA_CHAMADA)
    const workspaceId = visto.resumo!.spaces[0]!.id
    await mockFunction(page, 'searchByMeaning', async () => ({
      results: [{ kind: 'notes', id: 'n', workspaceId, collectionId: null, title: 'Veterinário' }],
      incomplete: true,
    }))
    await page.getByLabel('Sua pergunta').fill('felino')
    await acionarBotao(buscar)
    const lista = page.getByRole('list', { name: 'Registros encontrados' })
    await expect(lista.getByRole('link', { name: 'Veterinário' })).toBeVisible()
    await expect(page.getByText('repita a busca para ver mais')).toBeVisible()
    await semViolacoes(page, 'busca')
  })

  test('espaço compartilhado só entra pelo dono, e os membros são avisados', async ({
    page,
    browser,
  }) => {
    test.slow()
    await signUpAndEnter(page, uniqueEmail('assistente-dono'))
    await criarEspaco(page, 'Nossa casa')
    const contexto = await browser.newContext()
    const outra = await contexto.newPage()
    await convidar(page, outra, 'editor')

    await comOrcamento(outra)
    await outra.goto('/assistente')
    const linha = outra.getByRole('listitem').filter({ hasText: 'Nossa casa' })
    await expect(linha).toContainText('Não autorizado', PRIMEIRA_CHAMADA)
    await expect(outra.getByRole('button', { name: 'Autorizar Nossa casa' })).toHaveCount(0)

    await comOrcamento(page)
    await page.goto('/assistente')
    await acionarBotao(page.getByRole('button', { name: 'Autorizar Nossa casa' }))
    await responder(page, 'Autorizar espaço')
    await expect(page.getByRole('button', { name: 'Revogar Nossa casa' })).toBeVisible(
      PRIMEIRA_CHAMADA,
    )

    await outra.goto('/hoje')
    const faixa = outra.getByRole('complementary', { name: 'Aviso do assistente de IA' })
    await expect(faixa).toContainText('Nossa casa')
    await semViolacoes(outra, 'aviso')
    await acionarBotao(faixa.getByRole('button', { name: 'Entendi' }))
    await expect(faixa).toHaveCount(0)
    await outra.goto('/assistente')
    await expect(linha).toContainText('Autorizado pelo dono', PRIMEIRA_CHAMADA)
    await expect(faixa).toHaveCount(0)
    await contexto.close()

    await acionarBotao(page.getByRole('button', { name: 'Revogar Nossa casa' }))
    await expect(page.getByRole('button', { name: 'Autorizar Nossa casa' })).toBeVisible()
  })
})
