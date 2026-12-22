import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { accountDoc, EMULATOR_ADMIN, signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Fase 5: rotas de retorno das conexões', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('integracoes'))
  })

  test('retorno incompleto e erro do serviço são explicados sem chamar o backend', async ({
    page,
  }) => {
    await page.goto('/integracoes/spotify/callback')
    await expect(page.getByRole('alert')).toContainText('O retorno do serviço veio incompleto')

    await page.goto('/integracoes/spotify/callback?error=access_denied')
    await expect(page.getByRole('alert')).toContainText('Nada foi conectado')

    await page.goto('/integracoes/youtube/callback')
    await expect(page.getByRole('alert')).toContainText('Serviço desconhecido.')

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações na rota de retorno').toEqual([])
  })

  test('configurações oferece a conexão de cada conta externa', async ({ page }) => {
    await page.goto('/configuracoes')
    await expect(page.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(page.getByText('Last.fm')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Conectar Discogs' })).toBeVisible()
    await expect(page.getByLabel('Usuário no ListenBrainz')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar ListenBrainz' })).toBeVisible()
  })
})

/** Grava o status de uma conexão como o backend faria, sem passar pelo serviço externo. */
async function seedConnection(
  page: Page,
  email: string,
  provider: 'spotify' | 'listenbrainz',
  options: {
    account?: string
    scopes?: string[]
    issue?: 'reauth'
    lastSuccessAt?: string
    lastError?: { code: string; at: string }
  } = {},
): Promise<void> {
  const text = (value?: string) =>
    value === undefined ? { nullValue: null } : { stringValue: value }
  const { lastError } = options
  const response = await page.request.patch(
    await accountDoc(page, email, `integrations/${provider}`),
    {
      headers: EMULATOR_ADMIN,
      data: {
        fields: {
          provider: text(provider),
          connected: { booleanValue: true },
          connectedAt: text('2026-12-01T09:00:00.000Z'),
          account: text(options.account),
          scopes: { arrayValue: { values: (options.scopes ?? []).map((scope) => text(scope)) } },
          issue: text(options.issue),
          lastSuccessAt: text(options.lastSuccessAt),
          lastError: lastError
            ? { mapValue: { fields: { code: text(lastError.code), at: text(lastError.at) } } }
            : { nullValue: null },
        },
      },
    },
  )
  expect(response.ok(), 'status gravado no emulador').toBe(true)
}

/** Responde no lugar de uma função do backend. */
async function mockFunction(page: Page, name: string, reply: () => Promise<unknown>) {
  await page.route(`**/${name}`, async (route) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST',
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    await route.fulfill({ headers, json: { result: await reply() } })
  })
}

test.describe('Configurações: contas conectadas (LIFE-5)', () => {
  const READ = ['user-read-currently-playing', 'user-read-recently-played']
  let email = ''
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('contas')
    await signUpAndEnter(page, email)
  })

  const card = (page: Page, id: string) => page.locator(`section[aria-labelledby="${id}-titulo"]`)

  test('separa contas de serviços e mostra a mesma estrutura nas duas contas', async ({ page }) => {
    await seedConnection(page, email, 'spotify', {
      scopes: READ,
      lastSuccessAt: '2026-12-20T12:30:00.000Z',
    })
    await page.goto('/configuracoes')
    await expect(card(page, 'spotify').getByText('Conectada', { exact: true })).toBeVisible()
    await expect(card(page, 'spotify').getByText('20/12/2026, 12:30')).toBeVisible()
    await expect(card(page, 'listenbrainz').getByText('Não conectada')).toBeVisible()
    await expect(page.getByText('Nada aqui está conectado')).toHaveCount(0)

    const services = page.getByRole('region', { name: 'Serviços disponíveis' })
    await expect(services.getByText('Disponível não quer dizer conectado')).toBeVisible()
    await expect(services.getByRole('button')).toHaveCount(0)

    await seedConnection(page, email, 'listenbrainz', { account: 'ana' })
    await page.reload()
    for (const id of ['spotify', 'listenbrainz']) {
      await expect(card(page, id).locator('dt')).toHaveText([
        'Conta',
        'Conectada em',
        'Última atualização',
      ])
      await expect(card(page, id).getByRole('button', { name: /Atualizar/ })).toBeVisible()
      await expect(card(page, id).getByRole('button', { name: /Trocar conta/ })).toBeVisible()
      await expect(card(page, id).getByRole('button', { name: /Desconectar/ })).toBeVisible()
    }
    await expect(card(page, 'listenbrainz').getByText('Nenhuma registrada')).toBeVisible()
  })

  test('expiração e revogação pedem reconexão, também após recarregar', async ({ page }) => {
    const spotify = card(page, 'spotify')
    for (const state of [
      { issue: 'reauth' as const },
      { lastError: { code: 'reauth', at: '2026-12-21T08:00:00.000Z' } },
    ]) {
      await seedConnection(page, email, 'spotify', { scopes: READ, ...state })
      await page.goto('/configuracoes')
      await page.reload()
      await expect(spotify.getByText('Precisa de atenção')).toBeVisible()
      await expect(spotify.getByRole('alert')).toContainText('expirou ou foi recusada')
      await expect(spotify.getByRole('button', { name: 'Reconectar Spotify' })).toBeVisible()
    }
    await expect(spotify.getByRole('alert')).toContainText('Falha em 21/12/2026, 08:00')

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /configuracoes').toEqual([])
  })

  test('consentimento negado mantém a conta que já estava conectada', async ({ page }) => {
    await seedConnection(page, email, 'spotify', { scopes: READ })
    await page.goto('/integracoes/spotify/callback?error=access_denied')
    await expect(page.getByRole('alert')).toContainText('Nada foi conectado')
    await page.getByRole('link', { name: 'Voltar para Configurações' }).click()
    // Com a suíte completa, o emulador responde mais devagar: 5 s não bastam às vezes.
    await expect(card(page, 'spotify').getByText('Conectada', { exact: true })).toBeVisible({
      timeout: 15_000,
    })
  })

  test('ListenBrainz: tenta de novo depois de uma falha, troca a conta e desconecta', async ({
    page,
  }) => {
    const listenbrainz = card(page, 'listenbrainz')
    await seedConnection(page, email, 'listenbrainz', {
      account: 'ana',
      lastError: { code: 'unavailable', at: '2026-12-21T08:00:00.000Z' },
    })
    await mockFunction(page, 'listenBrainzRecent', async () => {
      await seedConnection(page, email, 'listenbrainz', {
        account: 'ana',
        lastSuccessAt: '2026-12-22T10:00:00.000Z',
      })
      return { username: 'ana', listens: [] }
    })
    await mockFunction(page, 'connectListenBrainz', async () => {
      await seedConnection(page, email, 'listenbrainz', { account: 'bia' })
      return {
        provider: 'listenbrainz',
        connected: true,
        connectedAt: '2026-12-01T09:00:00.000Z',
        account: 'bia',
      }
    })
    await page.goto('/configuracoes')
    await expect(listenbrainz.getByRole('alert')).toContainText('não respondeu')
    await listenbrainz.getByRole('button', { name: /Tentar de novo/ }).click()
    await expect(listenbrainz.getByText('22/12/2026, 10:00')).toBeVisible()
    await expect(listenbrainz.getByRole('alert')).toHaveCount(0)

    await listenbrainz.getByRole('button', { name: /Trocar conta/ }).click()
    await listenbrainz.getByLabel('Usuário no ListenBrainz').fill('bia')
    await listenbrainz.getByRole('button', { name: 'Conectar ListenBrainz', exact: true }).click()
    await expect(listenbrainz.getByText('bia', { exact: true })).toBeVisible()
    await expect(listenbrainz.getByText('ana', { exact: true })).toHaveCount(0)

    // Desconectar usa a função real, no emulador.
    await listenbrainz.getByRole('button', { name: 'Desconectar ListenBrainz' }).click()
    await listenbrainz.getByRole('button', { name: 'Confirmar desconexão' }).click()
    await expect(listenbrainz.getByText('Não conectada')).toBeVisible({ timeout: 15_000 })
    await page.reload()
    await expect(listenbrainz.getByText('Não conectada')).toBeVisible()
  })
})
