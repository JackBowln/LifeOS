import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { fillSignUpForm, mockFunction, signUpAndEnter, uniqueEmail } from './fixtures'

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

  test('trocar de conta não mostra a música da conta anterior (LIFE-24)', async ({ page }) => {
    let account: 'primeira' | 'segunda' = 'primeira'
    let release = (): void => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await mockFunction(page, 'spotifyPlayback', async () => {
      const connected = account === 'primeira'
      if (!connected) await held
      return {
        connected,
        state: connected ? 'playing' : 'none',
        track: connected
          ? {
              name: 'Faixa da primeira conta',
              artist: 'Banda Teste',
              album: null,
              imageUrl: null,
              url: null,
              durationMs: 1000,
              progressMs: null,
            }
          : null,
        playedAt: null,
        fetchedAt: '2026-12-22T10:00:00.000Z',
        canControl: false,
        issue: null,
      }
    })
    await page.goto('/hoje')
    const widget = page.getByTestId('widget-musica')
    await expect(widget.getByText('Faixa da primeira conta')).toBeVisible()

    // Daqui em diante sem recarregar: o que estava na memória continuaria nela.
    await page.evaluate(() => Object.assign(window, { semRecarregar: true }))
    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox').fill('Configurações')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Sair da conta', exact: true }).click()
    await expect(page).toHaveURL(/\/entrar/)
    account = 'segunda'
    await fillSignUpForm(page, uniqueEmail('musica-outra'))
    await expect(widget).toBeVisible()
    await expect(page.getByText('Faixa da primeira conta')).toHaveCount(0)
    release()
    await expect(widget.getByText('Spotify não conectado.')).toBeVisible()
    expect(await page.evaluate(() => 'semRecarregar' in window)).toBe(true)
  })

  test('cifra e letra: guardar, mudar o tom e buscar na LRCLIB (LIFE-76)', async ({ page }) => {
    // Versos inventados: nenhuma letra real entra no repositório.
    const lyrics = {
      id: 42,
      trackName: 'Barco de papel',
      artistName: 'Banda Teste',
      albumName: 'Disco de teste',
      duration: 200,
      instrumental: false,
      plainLyrics: 'Barco na água\nVai sem parar',
      syncedLyrics: null,
    }
    const requests: string[] = []
    let offline = true
    await page.route('https://lrclib.net/**', (route) => {
      requests.push(route.request().url())
      if (offline) return route.abort()
      return route.fulfill({
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: route.request().url().includes('/search') ? [lyrics] : lyrics,
      })
    })

    await page.goto('/musica')
    const songs = page.getByRole('region', { name: 'Minhas músicas' })
    await expect(songs.getByText('Nenhuma música guardada.')).toBeVisible()
    await songs.getByRole('button', { name: 'Adicionar música' }).click()
    await expect(songs.getByRole('alert')).toHaveText('Informe o título')
    await songs.getByLabel('Título').fill('Barco de papel')
    await songs.getByLabel('Artista (opcional)').fill('Banda Teste')
    await songs.getByRole('button', { name: 'Adicionar música' }).click()

    await expect(page.getByRole('heading', { name: 'Barco de papel', level: 1 })).toBeVisible()
    expect(requests, 'nada sai do app sem pedir').toEqual([])

    // Cifra: a origem é obrigatória.
    await page.getByRole('button', { name: 'Adicionar cifra' }).click()
    const chart = page.getByLabel('Cifra ou letra')
    await expect(chart).toBeFocused()
    await chart.fill('[Refrão]\nC     G7/B\nBarco na água\n\ne|--3--2-|')
    await page.getByRole('button', { name: 'Salvar música' }).click()
    await expect(page.getByRole('alert')).toHaveText('Informe de onde veio a cifra')

    // Sair com mudanças pede confirmação, e recusar mantém o texto.
    page.once('dialog', (dialog) => void dialog.dismiss())
    await page.getByRole('link', { name: 'Todas as músicas' }).click()
    await expect(chart).toHaveValue(/Barco na água/)

    await page.getByLabel('Origem da cifra').fill('Tirei de ouvido')
    await page.getByLabel('Licença da cifra').selectOption({ label: 'Feita por mim' })
    await page.getByRole('button', { name: 'Salvar música' }).click()

    const cifra = page.getByTestId('cifra')
    await expect(cifra.getByRole('heading', { name: 'Refrão' })).toBeVisible()
    await expect(cifra.getByText('G7/B', { exact: true })).toBeVisible()
    await expect(page.getByText('Origem: Tirei de ouvido. Licença: Feita por mim.')).toBeVisible()
    await page.getByRole('button', { name: 'Subir meio tom' }).click()
    await page.getByRole('button', { name: 'Subir meio tom' }).click()
    await expect(cifra.getByText('A7/C#', { exact: true })).toBeVisible()
    await expect(page.getByText('2 semitons acima')).toBeVisible()
    await page.getByRole('button', { name: 'Voltar ao original' }).click()
    await expect(cifra.getByText('G7/B', { exact: true })).toBeVisible()

    // Letra: falha visível, nova tentativa, escolha e origem.
    await page.getByRole('button', { name: 'Buscar letra' }).click()
    await expect(page.getByRole('alert')).toContainText('Não foi possível falar com a LRCLIB')
    offline = false
    await page.getByRole('button', { name: 'Buscar letra' }).click()
    await page.getByRole('button', { name: /^Usar Barco de papel/ }).click()
    await expect(page.getByTestId('letra')).toContainText('Vai sem parar')
    await expect(page.getByRole('link', { name: 'LRCLIB (nova aba)' })).toBeVisible()
    await expect(page.getByText(/Licença: a LRCLIB não informa/)).toBeVisible()

    // Recarregar busca de novo pelo identificador: o texto não estava guardado.
    requests.length = 0
    await page.reload()
    await expect(page.getByTestId('letra')).toContainText('Vai sem parar')
    expect(requests).toEqual(['https://lrclib.net/api/get/42'])

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      // Recarrega: trocar o tema com a página aberta faz o axe medir cores no meio da transição.
      await page.reload()
      await expect(page.getByTestId('letra')).toBeVisible()
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations).toEqual([])
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'sem rolagem lateral',
    ).toBe(true)

    // Lixeira e volta.
    await page.getByRole('button', { name: 'Lixeira' }).click()
    await expect(page).toHaveURL(/\/musica$/)
    await songs.getByText('Lixeira (1)').click()
    await songs.getByRole('button', { name: 'Restaurar Barco de papel' }).click()
    await expect(songs.getByRole('link', { name: /Barco de papel/ })).toContainText('Cifra e Letra')
  })

  test('guarda a faixa do Spotify e toca essa mesma faixa (LIFE-76)', async ({ page }) => {
    const ID = '4uLU6hMCjMI75M1A2tKUQC'
    const playback = (state: string) => ({
      connected: true,
      state,
      track: {
        name: 'Barco de papel',
        artist: 'Banda Teste',
        album: null,
        imageUrl: null,
        url: `https://open.spotify.com/track/${ID}`,
        durationMs: 1000,
        progressMs: null,
      },
      playedAt: state === 'last' ? '2026-12-22T09:00:00.000Z' : null,
      fetchedAt: '2026-12-22T10:00:00.000Z',
      canControl: true,
      issue: null,
    })
    await mockFunction(page, 'spotifyPlayback', async () => playback('last'))
    await mockFunction(page, 'spotifyControl', async () => playback('playing'))

    await page.goto('/musica')
    await page.getByRole('button', { name: 'Guardar Barco de papel' }).click()
    await expect(page.getByRole('heading', { name: 'Barco de papel', level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: /Abrir no Spotify/ })).toHaveAttribute(
      'href',
      `https://open.spotify.com/track/${ID}`,
    )

    const command = page.waitForRequest(
      (request) => request.url().endsWith('/spotifyControl') && request.method() === 'POST',
    )
    await page.getByRole('button', { name: 'Tocar no Spotify' }).click()
    expect((await command).postDataJSON()).toEqual({ data: { action: 'play', trackId: ID } })
    await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()

    // Já guardada: o botão não aparece de novo.
    await page.getByRole('link', { name: 'Todas as músicas' }).click()
    await expect(
      page.getByRole('region', { name: 'Minhas músicas' }).getByRole('link', {
        name: /Barco de papel/,
      }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Guardar Barco de papel' })).toHaveCount(0)
  })
})
