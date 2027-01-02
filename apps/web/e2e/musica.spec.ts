import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  acionarBotao,
  fillSignUpForm,
  mockFunction,
  novaMusica,
  responder,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
} from './fixtures'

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
    await expect(page.getByRole('heading', { name: 'Spotify', level: 3 })).toBeVisible()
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
    await page.goto('/configuracoes?grupo=conexoes')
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
    const recentes = page.getByRole('list', { name: 'Faixas recentes' })
    const recente = (nome: string) => recentes.getByRole('listitem').filter({ hasText: nome })
    await expect(recente('Uma').getByRole('img', { name: 'Capa de Disco Uma' })).toBeVisible()
    await expect(recente('Duas').getByRole('img', { name: 'Sem capa' })).toBeVisible()
    await expect(recente('Duas').getByText('Radiohead')).toBeVisible()
    await expect(recente('Uma').getByRole('link')).toHaveAttribute('href', /open\.spotify\.com/)
    // A capa aparece inteira e o nome fica embaixo dela, nunca por cima (ADR-090).
    const capa = recente('Uma').getByRole('img')
    await expect(capa).toHaveCSS('object-fit', 'contain')
    const [imagem, nome] = [
      await capa.boundingBox(),
      await recente('Uma').getByText('Uma').first().boundingBox(),
    ]
    expect(nome!.y).toBeGreaterThanOrEqual(imagem!.y + imagem!.height)
    await expect(spotify.getByText('Dados, capas e fotos: Spotify.')).toBeVisible()
    // Com o Spotify conectado, o destaque vem antes das músicas guardadas.
    await expect(page.locator('main h2').first()).toHaveText('Spotify')

    const historico = page.getByRole('region', { name: 'Histórico' })
    const escuta = (nome: string) => historico.getByRole('listitem').filter({ hasText: nome })
    await escuta('Army').scrollIntoViewIfNeeded()
    await expect(escuta('Jóga').getByRole('img', { name: 'Capa de Disco Jóga' })).toBeVisible()
    // Imagem que não abre e escuta sem capa mostram a mesma alternativa.
    await expect(escuta('Hunter').getByRole('img', { name: 'Sem capa' })).toBeVisible()
    await expect(escuta('Army').getByRole('img', { name: 'Sem capa' })).toBeVisible()
    await expect(page.getByText(/ListenBrainz\. Capas: Cover Art Archive/)).toBeVisible()

    for (const tema of ['light', 'dark'] as const) {
      await usarTema(page, tema)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations, `violações no tema ${tema}`).toEqual([])
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'sem rolagem lateral',
      ).toBe(true)
    }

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
    await page.getByRole('dialog').getByRole('combobox').fill('Configurações')
    await page.keyboard.press('Enter')
    await page.getByRole('link', { name: /^Conta/ }).click()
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
    await songs.getByRole('button', { name: 'Nova música' }).click()
    const folha = page.getByRole('dialog', { name: 'Nova música' })
    await folha.getByRole('button', { name: 'Adicionar música' }).click()
    await expect(folha.getByRole('alert')).toHaveText('Informe o título')
    await folha.getByRole('button', { name: 'Cancelar' }).click()
    await novaMusica(page, 'Barco de papel', 'Banda Teste')
    expect(requests, 'nada sai do app sem pedir').toEqual([])

    // Cifra: a origem é obrigatória.
    await page.getByRole('button', { name: 'Adicionar cifra' }).click()
    const chart = page.getByLabel('Cifra ou letra')
    await expect(chart).toBeFocused()
    await chart.fill('[Refrão]\nC     G7/B\nBarco na água\n\ne|--3--2-|')
    await page.getByRole('button', { name: 'Salvar música' }).click()
    await expect(page.getByRole('alert')).toHaveText('Informe de onde veio a cifra')

    // Sair com mudanças pede confirmação, e recusar mantém o texto.
    await page.getByRole('link', { name: 'Todas as músicas' }).click()
    await responder(page, 'Cancelar')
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

  test('desenho dos acordes, troca de tom e capotraste (LIFE-79)', async ({ page }) => {
    const pedidos: string[] = []
    let falhar = true
    // Só o arquivo de dados: com parâmetros na URL, é o módulo do Vite que informa o endereço dele.
    const dados = (url: URL) => /chord-shapes.*\.json$/.test(url.pathname) && !url.search
    await page.route(dados, (route) => {
      pedidos.push(route.request().url())
      return falhar ? route.abort() : route.continue()
    })
    await page.goto('/musica')
    await novaMusica(page, 'Vento leste')
    await page.getByRole('button', { name: 'Adicionar cifra' }).click()
    await page.getByLabel('Cifra ou letra').fill('F     Bb    C   F7/C\nVento que vem de lá')
    await page.getByLabel('Origem da cifra').fill('Tirei de ouvido')
    await page.getByLabel('Licença da cifra').selectOption({ label: 'Feita por mim' })
    expect(pedidos, 'só baixa ao abrir uma cifra').toEqual([])
    await page.getByRole('button', { name: 'Salvar música' }).click()

    // A falha nos desenhos não esconde a cifra.
    const cifra = page.getByTestId('cifra')
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar os desenhos')
    await expect(cifra.getByText('Bb', { exact: true })).toBeVisible()
    falhar = false
    await page.getByRole('button', { name: 'Tentar de novo' }).click()

    const desenhos = page.getByRole('region', { name: 'Desenhos dos acordes' })
    await expect(
      desenhos.getByRole('img', {
        name: 'C: 6ª muda, 5ª casa 3, 4ª casa 2, 3ª solta, 2ª casa 1, 1ª solta',
      }),
    ).toBeVisible()
    await expect(desenhos.getByRole('img', { name: /^F: .*pestana na casa 1$/ })).toBeVisible()
    await expect(desenhos.getByRole('listitem').filter({ hasText: 'F7/C' })).toContainText(
      'sem desenho',
    )

    await page.getByRole('button', { name: 'Usar formas mais fáceis' }).click()
    await expect(page.getByText(/Capotraste na casa \d\. O som continua/)).toBeVisible()
    await expect(cifra.getByText('Bb', { exact: true })).toHaveCount(0)
    await expect(desenhos.getByRole('img', { name: /^F:/ })).toHaveCount(0)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.reload()
      await page.getByRole('button', { name: 'Usar formas mais fáceis' }).click()
      await expect(desenhos.getByRole('img').first()).toBeVisible()
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations).toEqual([])
      if (process.env.CAPTURA)
        await page.screenshot({
          path: `${process.env.CAPTURA}/l79-${colorScheme}-${test.info().project.name}.png`,
          fullPage: true,
        })
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'sem rolagem lateral',
    ).toBe(true)
    await page.getByRole('button', { name: 'Tirar o capotraste' }).click()
    await expect(cifra.getByText('Bb', { exact: true })).toBeVisible()

    if (process.env.CAPTURA)
      await desenhos.screenshot({
        path: `${process.env.CAPTURA}/l79-pestana-${test.info().project.name}.png`,
      })

    // Mudar o tom muda os desenhos.
    await page.getByRole('button', { name: 'Subir meio tom' }).click()
    await page.getByRole('button', { name: 'Subir meio tom' }).click()
    await expect(desenhos.getByRole('img', { name: /^D: / })).toBeVisible()
    await expect(desenhos.getByRole('img', { name: /^Bb: / })).toHaveCount(0)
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
        imageUrl: 'https://i.scdn.co/barco',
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
    await page.route('https://i.scdn.co/**', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
      }),
    )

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

    // Favorita com a capa que o Spotify já mandou, e o link para lá (LIFE-101).
    await expect(page.getByText(/Marque a estrela ao lado/)).toBeVisible()
    await page.getByRole('button', { name: 'Favorita: Barco de papel' }).click()
    const favoritas = page.getByRole('list', { name: 'Músicas favoritas' })
    await expect(favoritas.getByRole('img', { name: 'Capa de Barco de papel' })).toBeVisible()
    await expect(favoritas.getByText('Banda Teste')).toBeVisible()
    await expect(favoritas.getByRole('link', { name: /Abrir no Spotify/ })).toHaveAttribute(
      'href',
      `https://open.spotify.com/track/${ID}`,
    )
  })

  test.describe('tocar uma faixa sem salvar (LIFE-94)', () => {
    const ID = '4uLU6hMCjMI75M1A2tKUQC'
    const OUTRA = '1111111111111111111111'
    const faixa = (id: string, name: string) => ({
      name,
      artist: 'Banda Teste, Convidada',
      album: null,
      imageUrl: null,
      mainArtist: {
        name: 'Banda Teste',
        url: 'https://open.spotify.com/artist/1',
        imageUrl: null,
      },
      url: `https://open.spotify.com/track/${id}`,
      durationMs: 200_400,
      progressMs: null,
    })
    // Versos inventados: nenhuma letra real entra no repositório.
    const letra = (id: number, duration: number, trackName = 'Barco de papel') => ({
      id,
      trackName,
      artistName: 'Banda Teste',
      albumName: `Disco ${id}`,
      duration,
      instrumental: false,
      plainLyrics: `Verso inventado ${id}`,
      syncedLyrics: null,
    })
    const inicial = {
      recentes: true,
      semLetra: false,
      spotifyFora: false,
      semAcordes: false,
      acordes: { status: 'unavailable' } as object,
    }
    const estado = { ...inicial }
    let pedidos: string[] = []

    test.beforeEach(async ({ page }) => {
      Object.assign(estado, inicial)
      pedidos = []
      await page.route('https://lrclib.net/**', (route) => {
        const url = new URL(route.request().url())
        pedidos.push(url.pathname + url.search)
        if (estado.semLetra) return route.abort()
        const nome = url.searchParams.get('track_name')
        return route.fulfill({
          headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
          json:
            nome === 'Barco de papel'
              ? [letra(41, 250), letra(42, 201)]
              : [letra(51, 250, nome!), letra(52, 90, nome!)],
        })
      })
      await mockFunction(page, 'spotifyPlayback', async () => ({
        connected: true,
        state: 'playing',
        track: faixa(OUTRA, 'Casa amarela'),
        playedAt: null,
        fetchedAt: '2026-12-31T10:00:00.000Z',
        canControl: true,
        issue: null,
      }))
      await mockFunction(page, 'spotifyRecent', async () => ({
        connected: true,
        issue: null,
        items: estado.recentes
          ? [
              {
                playedAt: '2026-12-31T09:00:00.000Z',
                track: faixa(ID, 'Barco de papel - Remastered 2011'),
              },
            ]
          : [],
      }))
      await mockFunction(page, 'spotifyControl', async () => ({
        connected: true,
        state: 'none',
        track: null,
        playedAt: null,
        fetchedAt: '2026-12-31T10:00:01.000Z',
        canControl: true,
        issue: null,
      }))
      // Depois da resposta normal: vale a última rota registrada.
      await page.route('**/spotifyRecent', (route) =>
        estado.spotifyFora ? route.abort() : route.fallback(),
      )
      await mockFunction(page, 'songChords', async () => estado.acordes)
      await page.route('**/songChords', (route) =>
        estado.semAcordes ? route.abort() : route.fallback(),
      )
      await page.goto('/musica')
    })

    test('acordes da base por parte, com troca de tom, falha própria e faixa ausente', async ({
      page,
    }) => {
      estado.semAcordes = true
      await page
        .getByRole('list', { name: 'Faixas recentes' })
        .getByRole('link', { name: /^Tocar no violão/ })
        .click()
      const cifra = page.getByRole('region', { name: 'Cifra', exact: true })
      // A falha dos acordes não esconde a letra nem o atalho.
      await expect(cifra.getByRole('alert')).toContainText('Acordes:')
      await expect(page.getByTestId('letra')).toHaveText('Verso inventado 42')
      await expect(cifra.getByRole('button', { name: 'Colar cifra' })).toBeVisible()

      estado.semAcordes = false
      estado.acordes = {
        status: 'found',
        parts: [
          { kind: 'verse', number: 1, chords: ['C', 'F#m', 'G7'] },
          { kind: 'verse', number: 2, chords: ['C', 'Emaj7'] },
          { kind: 'chorus', number: 1, chords: ['F'] },
        ],
      }
      await cifra.getByRole('button', { name: 'Tentar de novo' }).click()
      const acordes = cifra.getByTestId('cifra')
      await expect(acordes.getByRole('heading')).toHaveText(['Verso 1', 'Verso 2', 'Refrão'])
      await expect(cifra.getByText(/Não estão alinhados à letra e podem ter erros/)).toBeVisible()
      await expect(cifra.getByRole('link', { name: /Chordonomicon/ })).toBeVisible()
      // Os desenhos são os mesmos da cifra colada (LIFE-79).
      const desenhos = cifra.getByRole('region', { name: 'Desenhos dos acordes' })
      await expect(desenhos.getByRole('img').first()).toBeVisible()
      for (const tema of ['light', 'dark'] as const) {
        await usarTema(page, tema)
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
          .analyze()
        expect(results.violations, `violações no tema ${tema}`).toEqual([])
        if (process.env['CAPTURA'])
          await page.screenshot({
            path: `${process.env['CAPTURA']}/l94-acordes-${tema}-${test.info().project.name}.png`,
            fullPage: true,
          })
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'sem rolagem lateral',
      ).toBe(true)
      await cifra.getByRole('button', { name: 'Subir meio tom' }).click()
      await expect(acordes.getByText('Gm', { exact: true })).toBeVisible()
      await expect(acordes.getByText('F#m', { exact: true })).toHaveCount(0)

      // Sem divisão em partes: diz isso e não inventa nomes.
      estado.acordes = {
        status: 'found',
        parts: [{ kind: null, number: null, chords: ['C', 'G'] }],
      }
      await page.reload()
      await expect(cifra.getByText(/não diz o que é verso ou refrão/)).toBeVisible()
      await expect(acordes.getByRole('heading')).toHaveCount(0)

      estado.acordes = { status: 'not_found' }
      await page.reload()
      await expect(cifra.getByText('Não achei os acordes desta faixa.')).toBeVisible()
      await expect(acordes).toHaveCount(0)
      await expect(cifra.getByRole('link', { name: /Procurar no Cifra Club/ })).toBeVisible()
    })

    test('letra automática, recarregar, colar a cifra e reabrir a salva', async ({ page }) => {
      const recentes = page.getByRole('list', { name: 'Faixas recentes' })
      const tocar = recentes.getByRole('link', { name: /^Tocar no violão/ })
      expect(pedidos, 'nada sai do app antes de abrir a faixa').toEqual([])
      await acionarBotao(tocar)
      await expect(page).toHaveURL(new RegExp(`/musica/faixa/${ID}$`))
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Barco de papel - Remastered 2011',
      )
      // A versão com a mesma duração, sem perguntar; a busca vai sem "Remastered".
      await expect(page.getByTestId('letra')).toHaveText('Verso inventado 42')
      expect(pedidos).toEqual(['/api/search?track_name=Barco+de+papel&artist_name=Banda+Teste'])
      await expect(page.getByText(/são enviados à LRCLIB/)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Tocar no Spotify' })).toBeVisible()

      // Recarregar mantém a página, mesmo com a faixa já fora das recentes.
      estado.recentes = false
      await page.reload()
      await expect(page.getByTestId('letra')).toHaveText('Verso inventado 42')

      for (const tema of ['light', 'dark'] as const) {
        await usarTema(page, tema)
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
          .analyze()
        expect(results.violations, `violações no tema ${tema}`).toEqual([])
        if (process.env['CAPTURA'])
          await page.screenshot({
            path: `${process.env['CAPTURA']}/l94-${tema}-${test.info().project.name}.png`,
            fullPage: true,
          })
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'sem rolagem lateral',
      ).toBe(true)

      // Nada foi salvo só por abrir.
      const voltar = page.getByRole('link', { name: 'Voltar a Música' })
      await voltar.click()
      const guardadas = page.getByRole('region', { name: 'Minhas músicas' })
      await expect(guardadas.getByText('Nenhuma música guardada.')).toBeVisible()
      await page.goBack()

      // O atalho sugere a origem. O site é interceptado: nada sai.
      await page
        .context()
        .route('https://www.cifraclub.com.br/**', (route) => route.fulfill({ body: 'Busca' }))
      const aberta = page.waitForEvent('popup')
      await page.getByRole('link', { name: /Procurar no Cifra Club/ }).click()
      const busca = await aberta
      expect(new URL(busca.url()).searchParams.get('q')).toBe('Barco de papel Banda Teste')
      await busca.close()
      await page.getByRole('button', { name: 'Colar cifra' }).click()
      const origem = page.getByLabel('Origem da cifra')
      await expect(origem).toHaveValue('Cifra Club')
      const salvar = page.getByRole('button', { name: 'Salvar em Minhas músicas' })
      await salvar.click()
      await expect(page.getByRole('alert')).toHaveText('Cole a cifra antes de salvar.')
      const campo = page.getByRole('textbox', { name: 'Cifra', exact: true })
      await campo.fill('C     G7\nBarco na água')
      await origem.fill('')
      await salvar.click()
      await expect(page.getByRole('alert')).toHaveText('Informe de onde veio a cifra')

      // Sair com a cifra colada pede confirmação, e recusar mantém o texto.
      await voltar.click()
      await responder(page, 'Cancelar')
      await expect(campo).toHaveValue(/Barco na água/)
      if (process.env['CAPTURA'])
        await page.screenshot({
          path: `${process.env['CAPTURA']}/l94-colar-${test.info().project.name}.png`,
          fullPage: true,
        })

      await origem.fill('Cifra Club')
      await salvar.click()
      await expect(page.getByText(/foi salva em Minhas músicas\./)).toBeVisible()
      await expect(page.getByTestId('cifra').getByText('G7', { exact: true })).toBeVisible()
      await expect(page.getByText(/Origem: Cifra Club\. Licença: Protegida/)).toBeVisible()
      // A letra escolhida foi junto, só pelo identificador.
      await expect(page.getByTestId('letra')).toHaveText('Verso inventado 42')

      // Abrir a faixa de novo leva à música salva.
      estado.recentes = true
      await page.goto('/musica')
      await acionarBotao(tocar)
      await expect(page.getByTestId('cifra').getByText('G7', { exact: true })).toBeVisible()
      await expect(page).not.toHaveURL(/faixa/)
    })

    test('na dúvida a pessoa escolhe, e cada falha fica no seu lugar', async ({ page }) => {
      const spotify = page.getByRole('region', { name: 'Spotify', exact: true })
      estado.semLetra = true
      await spotify.getByRole('link', { name: /^Tocar no violão/ }).click()
      await expect(page.getByRole('alert')).toContainText('Não foi possível falar com a LRCLIB')
      // A falha da letra não esconde a cifra.
      await expect(page.getByRole('button', { name: 'Colar cifra' })).toBeVisible()
      estado.semLetra = false
      await page.getByRole('button', { name: 'Buscar letra' }).click()
      await expect(page.getByText('Escolha o registro da sua versão:')).toBeVisible()
      await expect(page.getByTestId('letra')).toHaveCount(0)
      await page.getByRole('button', { name: /^Usar Casa amarela.*1:30/ }).click()
      await expect(page.getByTestId('letra')).toHaveText('Verso inventado 52')

      // Pelo endereço, sem os dados da faixa: procura nas recentes.
      estado.spotifyFora = true
      await page.goto('/hoje')
      await page.goto(`/musica/faixa/${ID}`)
      await expect(page.getByRole('alert')).toBeVisible()
      estado.spotifyFora = false
      await page.getByRole('button', { name: 'Tentar de novo' }).click()
      await expect(page.getByTestId('letra')).toHaveText('Verso inventado 42')

      // A faixa sai das recentes com a página aberta: a cifra em digitação continua.
      estado.recentes = false
      await page.getByRole('button', { name: 'Colar cifra' }).click()
      const campo = page.getByRole('textbox', { name: 'Cifra', exact: true })
      await campo.fill('C G7')
      const consulta = page.waitForResponse('**/spotifyControl')
      await page.getByRole('button', { name: 'Tocar no Spotify' }).click()
      await consulta
      await expect(campo).toHaveValue('C G7')
      await campo.fill('')

      // Fora das recentes: explica e leva de volta.
      await page.goto('/hoje')
      await page.goto(`/musica/faixa/${ID}`)
      await expect(page.getByRole('heading', { name: 'Faixa não encontrada' })).toBeVisible()
      await page.getByRole('link', { name: 'Voltar a Música' }).click()
      await expect(page).toHaveURL(/\/musica$/)
    })
  })

  test('a letra acompanha a faixa do Spotify, com ajuste e rolagem à mão (LIFE-95)', async ({
    page,
  }, info) => {
    test.setTimeout(90_000)
    const ID = '4uLU6hMCjMI75M1A2tKUQC'
    const inicio = new Date('2027-01-02T10:00:00.000Z')
    const estado = { id: ID, state: 'playing', progressMs: 10_000, comTempos: true }
    // Versos inventados, um a cada 5 segundos.
    const versos = Array.from({ length: 40 }, (_, n) => `Verso inventado ${n + 1}`)
    const tempo = (n: number) =>
      `[${String(Math.floor((n * 5) / 60)).padStart(2, '0')}:${String((n * 5) % 60).padStart(2, '0')}.00]`
    await page.route('https://lrclib.net/**', (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: [
          {
            id: 42,
            trackName: 'Barco de papel',
            artistName: 'Banda Teste',
            duration: 200,
            instrumental: false,
            plainLyrics: versos.join('\n'),
            syncedLyrics: estado.comTempos
              ? versos.map((verso, n) => `${tempo(n)} ${verso}`).join('\n')
              : null,
          },
        ],
      }),
    )
    const faixa = (id: string, progressMs: number | null) => ({
      name: 'Barco de papel',
      artist: 'Banda Teste',
      album: null,
      imageUrl: null,
      mainArtist: null,
      url: `https://open.spotify.com/track/${id}`,
      durationMs: 200_000,
      progressMs,
    })
    await mockFunction(page, 'spotifyPlayback', async () => ({
      connected: true,
      state: estado.state,
      track: faixa(estado.id, estado.progressMs),
      playedAt: null,
      fetchedAt: new Date(await page.evaluate(() => Date.now())).toISOString(),
      canControl: false,
      issue: null,
    }))
    await mockFunction(page, 'spotifyRecent', async () => ({
      connected: true,
      issue: null,
      items: [{ playedAt: '2027-01-02T09:00:00.000Z', track: faixa(ID, null) }],
    }))
    await mockFunction(page, 'songChords', async () => ({ status: 'not_found' }))

    await page.clock.install({ time: inicio })
    await page.goto(`/musica/faixa/${ID}`)
    const regiao = page.getByRole('region', { name: 'Letra', exact: true })
    const letra = page.getByTestId('letra')
    const atual = letra.locator('[aria-current]')
    const acompanhar = regiao.getByRole('button', { name: 'Acompanhar a música' })
    await expect(letra).toContainText('Verso inventado 1')
    await expect(atual).toHaveCount(0)
    await page.clock.pauseAt(new Date(inicio.getTime() + 60_000))
    await page.clock.runFor(30_000)
    await expect(acompanhar).toBeVisible()
    // A leitura diz 10 segundos de faixa; o relógio do teste leva o resto.
    await acionarBotao(acompanhar)
    await expect(atual).toHaveCount(1)
    const numero = async () => Number((await atual.textContent())!.match(/\d+/)![0])
    const partida = await numero()
    await page.clock.runFor(15_000)
    await expect.poll(numero).toBe(partida + 3)
    await expect(atual).toBeInViewport()

    // Rolar com a mão segura a letra; um toque volta ao verso atual.
    await letra.focus()
    await page.keyboard.press('End')
    await expect(letra.getByText('Verso inventado 40')).toBeInViewport()
    await page.clock.runFor(5_000)
    await expect(letra.getByText('Verso inventado 40')).toBeInViewport()
    await acionarBotao(regiao.getByRole('button', { name: 'Voltar ao verso atual' }))
    await expect(atual).toBeInViewport()
    await expect(letra).toBeFocused()
    await letra.hover()
    await page.mouse.wheel(0, 2000)
    await acionarBotao(regiao.getByRole('button', { name: 'Voltar ao verso atual' }))
    await expect(atual).toBeInViewport()

    // O axe usa temporizadores e não termina com o relógio parado.
    await page.clock.resume()
    for (const tema of ['light', 'dark'] as const) {
      await usarTema(page, tema)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(violations, `violações no tema ${tema}`).toEqual([])
      if (process.env['CAPTURA'])
        await page.screenshot({
          path: `${process.env['CAPTURA']}/l95-${tema}-${info.project.name}.png`,
        })
    }

    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 2000)

    // Dez passos de meio segundo valem um verso.
    const antes = await numero()
    for (let n = 0; n < 10; n += 1)
      await acionarBotao(regiao.getByRole('button', { name: 'Adiantar a letra meio segundo' }))
    await expect(regiao.getByText('Ajuste: +5,0 s')).toBeVisible()
    await expect.poll(numero).toBe(antes + 1)
    for (let n = 0; n < 10; n += 1)
      await acionarBotao(regiao.getByRole('button', { name: 'Atrasar a letra meio segundo' }))
    await expect.poll(numero).toBe(antes)

    // Pausa feita no celular: para na consulta seguinte, no ponto informado.
    Object.assign(estado, { state: 'paused', progressMs: 51_000 })
    await page.clock.runFor(30_000)
    await expect(regiao.getByText('Em pausa no Spotify.')).toBeVisible()
    await expect(atual).toHaveText('Verso inventado 11')
    await page.clock.runFor(12_000)
    await expect(atual).toHaveText('Verso inventado 11')

    // Outra faixa: explica e deixa a letra parada.
    Object.assign(estado, { state: 'playing', id: '1111111111111111111111' })
    await page.clock.runFor(30_000)
    await expect(regiao.getByText(/toque esta faixa no Spotify/)).toBeVisible()
    await expect(atual).toHaveCount(0)
    await expect(acompanhar).toHaveCount(0)
    await expect(letra).toContainText('Verso inventado 40')

    Object.assign(estado, { id: ID, comTempos: false })
    await page.clock.resume()
    await page.reload()
    await expect(regiao.getByText(/não tem o tempo dos versos/)).toBeVisible()
    await expect(letra).toContainText('Verso inventado 40')
    await expect(acompanhar).toHaveCount(0)
  })

  test('favoritos e listas sem conta de música conectada (LIFE-36)', async ({ page }) => {
    await page.goto('/musica')
    // Nenhum serviço conectado: tudo abaixo funciona só com o que a pessoa escreve.
    await expect(page.getByRole('button', { name: 'Conectar Spotify' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Conectar ListenBrainz' })).toBeVisible()
    // A página começa pelas músicas, e as conexões dividem um cartão só (LIFE-101).
    await expect(page.locator('main h2')).toHaveText(['Minhas músicas', 'Conectar contas'])

    const songs = page.getByRole('region', { name: 'Minhas músicas' })
    const heading = (name: string) => page.getByRole('heading', { name, level: 1 })
    const back = page.getByRole('link', { name: 'Todas as músicas' })
    const lists = page.getByRole('region', { name: 'Listas' })
    const listName = lists.getByLabel('Nome de uma lista nova ou existente')
    const putInList = lists.getByRole('button', { name: 'Pôr na lista' })
    for (const title of ['Barco de papel', 'Casa amarela', 'Dia de chuva']) {
      await novaMusica(page, title)
      if (title !== 'Dia de chuva') await back.click()
    }

    // Na página da música: nome vazio é recusado, lista nova é criada.
    await putInList.click()
    await expect(page.getByRole('alert')).toHaveText('Informe o nome da lista')
    await listName.fill('Violão na praia')
    await putInList.click()
    await expect(lists.getByRole('listitem')).toHaveText(['Violão na praia'])
    await expect(listName).toHaveValue('')
    await expect(page.getByRole('alert')).toHaveCount(0)

    // Outra grafia cai na lista que já existe.
    await back.click()
    await songs.getByRole('link', { name: 'Barco de papel' }).click()
    await expect(heading('Barco de papel')).toBeVisible()
    await listName.fill('violao na praia')
    await putInList.click()
    await expect(lists.getByRole('listitem')).toHaveText(['Violão na praia'])
    const favorite = page.getByRole('button', { name: 'Favorita', exact: true })
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')

    // Editar a música não perde a estrela nem a lista.
    await page.getByRole('button', { name: 'Editar' }).click()
    await page.getByLabel('Artista (opcional)').fill('Banda Teste')
    await page.getByRole('button', { name: 'Salvar música' }).click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await expect(lists.getByRole('listitem')).toHaveText(['Violão na praia'])

    await back.click()
    const show = songs.getByLabel('Mostrar')
    const titles = songs.getByRole('link')
    await expect(titles).toHaveCount(3)
    await show.selectOption({ label: 'Favoritas' })
    await expect(titles).toHaveText([/Barco de papel/])
    await show.selectOption({ label: 'Violão na praia' })
    await expect(titles).toHaveText([/Barco de papel/, /Dia de chuva/])

    // A escolha sobrevive a recarregar e à volta da página da música.
    await page.reload()
    await expect(titles).toHaveText([/Barco de papel/, /Dia de chuva/])
    await titles.last().click()
    await expect(heading('Dia de chuva')).toBeVisible()
    await page.goBack()
    await expect(titles).toHaveText([/Barco de papel/, /Dia de chuva/])

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'sem rolagem lateral',
    ).toBe(true)
    if (process.env['CAPTURA']) {
      await songs.screenshot({
        path: `${process.env['CAPTURA']}/l36-lista-${test.info().project.name}.png`,
      })
    }

    // Estrela pela lista, e favorita desmarcada some das favoritas.
    await show.selectOption({ label: 'Favoritas' })
    await songs.getByRole('button', { name: 'Favorita: Barco de papel' }).click()
    await expect(songs.getByText('Nenhuma favorita.')).toBeVisible()

    // Tirar a última música apaga a lista; o filtro volta a mostrar tudo.
    await show.selectOption({ label: 'Violão na praia' })
    for (const title of ['Barco de papel', 'Dia de chuva']) {
      await songs.getByRole('link', { name: title }).click()
      await expect(heading(title)).toBeVisible()
      if (process.env['CAPTURA']) {
        await page.screenshot({
          path: `${process.env['CAPTURA']}/l36-musica-${test.info().project.name}.png`,
        })
      }
      await lists.getByRole('button', { name: 'Tirar da lista Violão na praia' }).click()
      await expect(lists.getByRole('listitem')).toHaveCount(0)
      await page.goBack()
    }
    await expect(show).toHaveValue('')
    await expect(titles).toHaveCount(3)
  })
})
