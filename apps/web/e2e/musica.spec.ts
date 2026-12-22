import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockFunction, signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Fase 5: música pelo ListenBrainz', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('musica'))
  })

  test('sem conta conectada, a página pede o usuário público e não guarda nada', async ({
    page,
  }) => {
    await page.goto('/musica')
    await expect(page.getByRole('heading', { name: 'Música', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Conectar ListenBrainz' })).toBeVisible()
    await expect(page.locator('#musica-usuario')).toBeVisible()

    await page.getByRole('button', { name: 'Conectar ListenBrainz' }).click()
    await expect(page.getByText('Informe o usuário do ListenBrainz.')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
  })

  test('Spotify sem conexão oferece conectar, sem chamar o serviço externo', async ({ page }) => {
    await page.goto('/musica')
    await expect(page.getByRole('heading', { name: 'Spotify', level: 2 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pausar' })).toHaveCount(0)
    await expect(page.getByText('Você é levado ao Spotify para confirmar')).toBeVisible()
  })

  test('Hoje mostra o widget de música com o Spotify desconectado', async ({ page }) => {
    await page.goto('/hoje')
    const widget = page.getByTestId('widget-musica')
    await expect(widget).toBeVisible()
    await expect(widget.getByText('Spotify não conectado.')).toBeVisible()
    await expect(widget.getByRole('link', { name: 'Abrir Música' })).toHaveAttribute(
      'href',
      '/musica',
    )
  })

  test('Configurações: Spotify desconectado mostra conectar e nenhum controle de desconexão', async ({
    page,
  }) => {
    await page.goto('/configuracoes')
    const section = page.locator('section[aria-labelledby="spotify-titulo"]')
    await expect(section.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(section.getByRole('button', { name: 'Desconectar Spotify' })).toHaveCount(0)
  })

  test('capas, foto do artista e origem dos dados (LIFE-6)', async ({ page }) => {
    const PIXEL = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    )
    await page.route(/^https:\/\/(i\.scdn\.co|coverartarchive\.org)\//, (route) =>
      route.request().url().includes('quebrada')
        ? route.fulfill({ status: 404 })
        : route.fulfill({ contentType: 'image/png', body: PIXEL }),
    )
    const track = (name: string, imageUrl: string | null) => ({
      name,
      artist: 'Radiohead',
      album: `Disco ${name}`,
      imageUrl,
      url: 'https://open.spotify.com/track/1',
      durationMs: 1000,
      progressMs: null,
      mainArtist: {
        name: 'Radiohead',
        url: 'https://open.spotify.com/artist/1',
        imageUrl: 'https://i.scdn.co/foto',
      },
    })
    await mockFunction(page, 'spotifyPlayback', async () => ({
      connected: true,
      state: 'playing',
      track: track('Atual', 'https://i.scdn.co/atual'),
      playedAt: null,
      fetchedAt: '2026-12-22T10:00:00.000Z',
      canControl: false,
      issue: null,
    }))
    await mockFunction(page, 'spotifyRecent', async () => ({
      connected: true,
      issue: null,
      items: [
        { playedAt: '2026-12-22T09:00:00.000Z', track: track('Uma', 'https://i.scdn.co/uma') },
        { playedAt: '2026-12-22T08:00:00.000Z', track: track('Duas', null) },
      ],
    }))
    const listen = (listenedAt: number, name: string, coverUrl?: string) => ({
      listenedAt,
      artist: 'Björk',
      track: name,
      release: `Disco ${name}`,
      // Sem o campo: é o que as funções antigas respondem.
      ...(coverUrl ? { coverUrl } : {}),
    })
    await mockFunction(page, 'listenBrainzRecent', async () => ({
      username: 'ana',
      listens: [
        listen(1_700_000_300, 'Jóga', 'https://coverartarchive.org/release/a/1-250.jpg'),
        listen(1_700_000_200, 'Hunter', 'https://coverartarchive.org/release/quebrada'),
        listen(1_700_000_100, 'Army'),
      ],
    }))

    await page.goto('/musica')
    const spotify = page.getByRole('region', { name: 'Spotify', exact: true })
    await expect(spotify.getByRole('img', { name: 'Capa de Disco Atual' })).toBeVisible()
    await expect(spotify.getByRole('img', { name: 'Foto de Radiohead' })).toBeVisible()
    await expect(spotify.getByRole('link', { name: /Ver Radiohead no Spotify/ })).toHaveAttribute(
      'href',
      'https://open.spotify.com/artist/1',
    )
    const recente = (nome: string) => spotify.getByRole('listitem').filter({ hasText: nome })
    await expect(recente('Uma').getByRole('img', { name: 'Capa de Disco Uma' })).toBeVisible()
    await expect(recente('Duas').getByRole('img', { name: 'Sem capa' })).toBeVisible()
    await expect(spotify.getByText('Dados, capas e fotos: Spotify.')).toBeVisible()

    const historico = page.getByRole('region', { name: 'Histórico' })
    const escuta = (nome: string) => historico.getByRole('listitem').filter({ hasText: nome })
    await escuta('Army').scrollIntoViewIfNeeded()
    await expect(escuta('Jóga').getByRole('img', { name: 'Capa de Disco Jóga' })).toBeVisible()
    // Imagem que não abre e escuta sem capa mostram a mesma alternativa.
    await expect(escuta('Hunter').getByRole('img', { name: 'Sem capa' })).toBeVisible()
    await expect(escuta('Army').getByRole('img', { name: 'Sem capa' })).toBeVisible()
    await expect(page.getByText(/ListenBrainz\. Capas: Cover Art Archive/)).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'sem rolagem lateral',
    ).toBe(true)

    await page.goto('/hoje')
    const widget = page.getByTestId('widget-musica')
    await expect(widget.getByRole('link', { name: /Atual \(abre no Spotify/ })).toBeVisible()
  })
})
