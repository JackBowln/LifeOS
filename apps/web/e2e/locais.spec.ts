import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  abrirFormulario,
  acionarBotao,
  aviso,
  convidar,
  criarEspaco,
  enviarFolha,
  mockFunction,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

/** O openrouteservice e o OpenStreetMap são simulados: nenhum teste chama os serviços reais. */
const ENDERECOS: Record<string, { address: string; lat: number; lng: number }> = {
  casa: { address: 'Rua de Exemplo 1, Porto, Portugal', lat: 41.15, lng: -8.61 },
  escola: { address: 'Praça de Exemplo 2, Porto, Portugal', lat: 41.16, lng: -8.63 },
  mercado: { address: 'Mercado do Bolhão, Porto, Portugal', lat: 41.149, lng: -8.606 },
  museu: { address: 'Museu de Exemplo, Porto, Portugal', lat: 41.14, lng: -8.62 },
}

async function simularMapas(page: Page) {
  const buscas: string[] = []
  const rotas: unknown[] = []
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#dde5d8" stroke="#b8c4b0"/></svg>',
    }),
  )
  await mockFunction(page, 'searchPlaces', async (data) => {
    const { text } = data as { text: string }
    buscas.push(text)
    const chave = Object.keys(ENDERECOS).find((nome) => text.toLowerCase().includes(nome))
    return { matches: chave ? [ENDERECOS[chave]] : [] }
  })
  await mockFunction(page, 'travelTime', async (data) => {
    rotas.push(data)
    return { route: { seconds: 480, meters: 2140 } }
  })
  return { buscas, rotas }
}

/** O serviço está fora do ar: a função responde com o erro que o servidor daria. */
async function derrubarRotas(page: Page): Promise<void> {
  await page.route('**/travelTime', (route) =>
    route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 204 : 503,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      json: {
        error: {
          status: 'UNAVAILABLE',
          message: 'O openrouteservice não respondeu. Tente de novo.',
          details: { code: 'integration.exchange_failed' },
        },
      },
    }),
  )
}

const semViolacoes = async (page: Page, onde: string) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations, `violações em ${onde}`).toEqual([])
}

async function criarLocal(page: Page, nome: string, busca: string): Promise<void> {
  const folha = await abrirFormulario(page, 'Novo local')
  await folha.getByLabel('Nome do local').fill(nome)
  await folha.getByLabel('Endereço', { exact: true }).fill(busca)
  await acionarBotao(folha.getByRole('button', { name: 'Procurar' }))
  await folha.getByRole('radio').first().check()
  await enviarFolha(page, 'Criar local')
  await expect(aviso(page)).toContainText('Local criado.')
}

test.describe('Locais, mapas e deslocamento (LIFE-44)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('locais'))
  })

  test('salva locais, mostra o mapa e só dá o tempo que o serviço respondeu', async ({ page }) => {
    const { buscas, rotas } = await simularMapas(page)
    await page.goto('/locais')
    // A primeira leitura do emulador pode passar dos 5 s.
    await expect(page.getByText('Nenhum local salvo.')).toBeVisible({ timeout: 15_000 })

    const folha = await abrirFormulario(page, 'Novo local')
    await folha.getByLabel('Nome do local').fill('Casa')
    await folha.getByLabel('Endereço', { exact: true }).fill('lugar que não existe')
    await acionarBotao(folha.getByRole('button', { name: 'Criar local' }))
    await expect(folha.getByRole('alert')).toContainText('escolha um dos resultados')
    await folha.getByLabel('Endereço', { exact: true }).press('Enter')
    await expect(folha.getByText('Nenhum endereço encontrado.')).toBeVisible()
    await folha.getByLabel('Endereço', { exact: true }).fill('rua da casa, Porto')
    await acionarBotao(folha.getByRole('button', { name: 'Procurar' }))
    await folha.getByRole('radio', { name: ENDERECOS['casa']!.address }).check()
    await semViolacoes(page, 'folha de local')
    await enviarFolha(page, 'Criar local')
    // Só o texto do endereço sai do app; o nome que a pessoa deu, não.
    expect(buscas).toEqual(['lugar que não existe', 'rua da casa, Porto'])
    await criarLocal(page, 'Aulas', 'escola')

    // O mapa só pede quadros ao OpenStreetMap depois do toque.
    await expect(page.locator('.leaflet-tile')).toHaveCount(0)
    await acionarBotao(page.getByRole('button', { name: 'Ver no mapa' }))
    const mapa = page.getByRole('region', { name: 'Mapa dos locais' })
    await expect(mapa.getByRole('link', { name: 'OpenStreetMap contributors' })).toBeVisible()
    await expect(mapa.locator('.pino')).toHaveText(['1', '2'])

    await page.getByLabel('De', { exact: true }).selectOption({ label: 'Casa' })
    await page.getByLabel('Para', { exact: true }).selectOption({ label: 'Aulas' })
    await acionarBotao(page.getByRole('button', { name: 'Calcular tempo' }))
    await expect(page.getByText('De carro: 8 min · 2,1 km')).toBeVisible()
    await expect(page.getByRole('link', { name: '© openrouteservice by HeiGIT' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Data from OpenStreetMap' })).toBeVisible()
    expect(rotas).toEqual([
      { mode: 'carro', from: { lat: 41.15, lng: -8.61 }, to: { lat: 41.16, lng: -8.63 } },
    ])
    await semViolacoes(page, '/locais')
    await page.screenshot({ path: test.info().outputPath('locais.png'), fullPage: true })

    // Trocar o modo apaga o tempo anterior; sem resposta do serviço, nenhum tempo aparece.
    await derrubarRotas(page)
    await page.getByLabel('Como').selectOption({ label: 'A pé' })
    await expect(page.getByText(/8 min/)).toHaveCount(0)
    await acionarBotao(page.getByRole('button', { name: 'Calcular tempo' }))
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'O openrouteservice não respondeu. Tente de novo.',
    )
    await expect(page.getByText(/\d min/)).toHaveCount(0)

    await acionarBotao(page.getByRole('button', { name: 'Excluir local Aulas' }))
    await expect(page.getByRole('list', { name: 'Locais', exact: true })).not.toContainText('Aulas')
    await acionarBotao(page.getByRole('button', { name: 'Desfazer' }))
    await expect(page.getByRole('list', { name: 'Locais', exact: true })).toContainText('Aulas')
  })

  test('o roteiro da viagem mostra o mapa do dia e o tempo entre os itens', async ({ page }) => {
    const { buscas, rotas } = await simularMapas(page)
    await page.goto('/viagens')
    const viagem = await abrirFormulario(page, 'Nova viagem')
    await viagem.getByLabel('Nome da viagem').fill('Fim de ano')
    await viagem.getByLabel('Destino (opcional)').fill('Porto')
    await viagem.getByLabel('Ida').fill(todayLisbon(5))
    await enviarFolha(page, 'Criar viagem')
    await acionarBotao(page.getByRole('button', { name: 'Roteiro de Fim de ano' }))
    for (const [oque, hora, local] of [
      ['Compras', '10:00', 'Mercado'],
      ['Almoço', '12:00', 'lugar que não existe'],
      ['Exposição', '15:00', 'Museu'],
    ] as const) {
      const item = await abrirFormulario(
        page,
        'Novo item no roteiro de Fim de ano',
        'Novo item do roteiro',
      )
      await item.getByLabel('O que está planejado').fill(oque)
      await item.getByLabel('Dia (opcional)').fill(todayLisbon(5))
      await item.getByLabel('Hora (opcional)').fill(hora)
      await item.getByLabel('Local (opcional)').fill(local)
      await enviarFolha(page, 'Adicionar ao roteiro')
    }
    expect(buscas).toEqual([])

    await acionarBotao(page.getByRole('button', { name: /^Mapa e tempos de Dia 1/ }))
    const tempos = page.getByRole('list', { name: 'Tempo entre os locais' })
    await expect(tempos.getByRole('listitem')).toHaveText([
      'De Compras até Exposição: 8 min · 2,1 km',
    ])
    await expect(page.getByText('Endereço não encontrado: Almoço.')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Pontos: Mapa do dia' })).toContainText(
      ENDERECOS['mercado']!.address,
    )
    await expect(
      page
        .getByRole('region', { name: 'Mapa do dia' })
        .getByRole('link', { name: 'OpenStreetMap contributors' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: '© openrouteservice by HeiGIT' })).toBeVisible()
    expect([...buscas].sort()).toEqual([
      'Mercado, Porto',
      'Museu, Porto',
      'lugar que não existe, Porto',
    ])
    expect(rotas).toHaveLength(1)
    await semViolacoes(page, 'roteiro com mapa')
    await page.screenshot({ path: test.info().outputPath('viagem.png'), fullPage: true })

    // Outro modo reaproveita os endereços; com o serviço fora, os tempos somem.
    await derrubarRotas(page)
    await page.getByLabel('Como').selectOption({ label: 'De bicicleta' })
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'O openrouteservice não respondeu. Tente de novo.',
    )
    await expect(tempos).toHaveCount(0)
    expect(buscas).toHaveLength(3)
  })

  test('local apagado volta da lixeira, e o leitor só vê (LIFE-126)', async ({ page, browser }) => {
    test.slow()
    await criarEspaco(page, 'Família')
    await simularMapas(page)
    await page.goto('/locais')
    await criarLocal(page, 'Casa', 'casa')
    await acionarBotao(page.getByRole('button', { name: 'Excluir local Casa' }))
    await expect(aviso(page)).toContainText('Casa: excluído.')

    const leitor = await (await browser.newContext()).newPage()
    await convidar(page, leitor, 'viewer')
    await leitor.goto('/locais')
    await leitor.getByText('Lixeira de locais (1)').click()
    await expect(leitor.getByRole('list', { name: 'Lixeira de locais' })).toHaveText('Casa')
    await expect(leitor.getByRole('button', { name: /^Restaurar/ })).toHaveCount(0)

    await page.goto('/locais')
    await page.getByText('Lixeira de locais (1)').click()
    await semViolacoes(page, 'lixeira de locais')
    await acionarBotao(page.getByRole('button', { name: 'Restaurar Casa' }))
    await expect(aviso(page)).toContainText('Restaurado: Casa')
    await expect(page.getByRole('list', { name: 'Locais', exact: true })).toContainText(
      ENDERECOS['casa']!.address,
    )
    await expect(page.getByText('Lixeira de locais (1)')).toHaveCount(0)
  })
})
