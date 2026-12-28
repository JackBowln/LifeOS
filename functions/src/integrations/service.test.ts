import { createHash, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  GMAIL_DRAFT_SCOPE,
  GMAIL_READ_SCOPE,
  GOOGLE_CALENDAR_SCOPE,
  type CalendarEvent,
} from '@lifeos/contracts'
import {
  isCredentialKey,
  openCredential,
  sealCredential,
} from '../infrastructure/credential-cipher'
import {
  createIntegrationService,
  IntegrationError,
  type IntegrationDeps,
  type PendingAuth,
} from './service'

const ORIGIN = 'http://127.0.0.1:5173'
const NOW = new Date('2026-12-17T10:00:00.000Z')

const CONFIG = {
  spotify: { clientId: 'sp-client', clientSecret: 'sp-secret' },
  discogs: { consumerKey: 'dc-key', consumerSecret: 'dc-secret' },
  google: { clientId: 'gg-client', clientSecret: 'gg-secret' },
  icloud: { credentialKey: randomBytes(32).toString('base64') },
  github: {
    clientId: 'gh-client',
    clientSecret: 'gh-secret',
    credentialKey: randomBytes(32).toString('base64'),
  },
  gmail: {
    clientId: 'gm-client',
    clientSecret: 'gm-secret',
    credentialKey: randomBytes(32).toString('base64'),
  },
}

function memoryStore() {
  const pending = new Map<string, PendingAuth>()
  const connections = new Map<string, { status: unknown; secret: Record<string, string> }>()
  const pauses = new Map<string, string>()
  const copiedEvents = new Map<string, CalendarEvent>()
  return {
    copiedEvents,
    pending,
    connections,
    pauses,
    store: {
      async getPause(provider: string) {
        return pauses.get(provider) ?? null
      },
      async savePause(provider: string, until: string) {
        pauses.set(provider, until)
      },
      async savePending(id: string, value: PendingAuth) {
        pending.set(id, value)
      },
      async takePending(id: string, uid: string, provider: string) {
        const value = pending.get(id)
        if (!value || value.uid !== uid || value.provider !== provider) return null
        pending.delete(id)
        return value
      },
      async saveConnection(uid: string, status: unknown, secret: Record<string, string>) {
        connections.set(`${uid}:${(status as { provider: string }).provider}`, { status, secret })
      },
      async updateConnection(
        uid: string,
        current: { provider: string; connectedAt: string },
        patch: object,
        secret?: Record<string, string>,
      ) {
        const key = `${uid}:${current.provider}`
        const found = connections.get(key)
        const status = found?.status as { connectedAt: string } | undefined
        if (!found || status?.connectedAt !== current.connectedAt) return
        connections.set(key, {
          status: { ...status, ...patch },
          secret: { ...found.secret, ...secret },
        })
      },
      async getConnection(uid: string, provider: string) {
        const found = connections.get(`${uid}:${provider}`)
        return found ? (found.status as never) : null
      },
      async getSecret(uid: string, provider: string) {
        return connections.get(`${uid}:${provider}`)?.secret ?? null
      },
      async deleteConnection(uid: string, provider: string) {
        connections.delete(`${uid}:${provider}`)
      },
      async writeEvents(
        uid: string,
        current: { provider: string; connectedAt: string },
        change: { events: CalendarEvent[]; removed: string[]; replace: boolean },
      ) {
        const found = connections.get(`${uid}:${current.provider}`)
        const status = found?.status as { connectedAt: string } | undefined
        if (status?.connectedAt !== current.connectedAt) return
        if (change.replace) copiedEvents.clear()
        for (const event of change.events) copiedEvents.set(event.id, event)
        for (const id of change.removed) copiedEvents.delete(id)
      },
      async clearEvents() {
        copiedEvents.clear()
      },
    },
  }
}

interface Call {
  url: string
  init: { method: string; headers: Record<string, string>; body?: string }
}

/** Respostas por prefixo de URL. Sem rede: cada chamada fica registrada para conferência. */
function fakeFetch(
  routes: Record<string, { ok?: boolean; status?: number; body: string; retryAfter?: string }>,
) {
  const calls: Call[] = []
  const fetch = async (url: string, init: Call['init']) => {
    calls.push({ url, init })
    const key = Object.keys(routes).find((prefix) => url.startsWith(prefix))
    if (!key) throw new Error(`rota inesperada: ${url}`)
    const route = routes[key]!
    const status = route.status ?? (route.ok === false ? 500 : 200)
    const headers = { get: () => route.retryAfter ?? null }
    return { ok: route.ok ?? status < 400, status, headers, text: async () => route.body }
  }
  return { fetch, calls }
}

function build(
  overrides: Partial<IntegrationDeps> & { routes?: Parameters<typeof fakeFetch>[0] } = {},
) {
  const memory = memoryStore()
  const http = fakeFetch(overrides.routes ?? {})
  const deps: IntegrationDeps = {
    store: memory.store,
    fetch: http.fetch,
    now: () => NOW,
    randomId: () => 'state-abc',
    nonce: () => ({ nonce: 'nonce-1', timestamp: '1700000000' }),
    allowedOrigins: [ORIGIN],
    config: () => CONFIG,
    cipher: { isKey: isCredentialKey, seal: sealCredential, open: openCredential },
    ...overrides,
  }
  return { service: createIntegrationService(deps), memory, http }
}

describe('início da conexão', () => {
  it('Spotify: monta a URL com estado e a rota de retorno, e guarda a autorização do usuário', async () => {
    const { service, memory } = build()
    const { url } = await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    const parsed = new URL(url)
    expect(parsed.origin + parsed.pathname).toBe('https://accounts.spotify.com/authorize')
    expect(parsed.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/integracoes/spotify/callback`)
    expect(parsed.searchParams.get('state')).toBe('state-abc')
    expect(memory.pending.get('spotify_state-abc')).toMatchObject({
      uid: 'alice',
      provider: 'spotify',
      data: { redirectUri: `${ORIGIN}/integracoes/spotify/callback` },
    })
  })

  it('Discogs: pede o token de requisição e guarda o segredo dele para a troca', async () => {
    const { service, memory } = build({
      routes: {
        'https://api.discogs.com/oauth/request_token': {
          body: 'oauth_token=req-tok&oauth_token_secret=req-sec&oauth_callback_confirmed=true',
        },
      },
    })
    const { url } = await service.start('alice', { provider: 'discogs', origin: ORIGIN })
    expect(url).toBe('https://www.discogs.com/oauth/authorize?oauth_token=req-tok')
    expect(memory.pending.get('discogs_req-tok')).toMatchObject({
      uid: 'alice',
      data: { tokenSecret: 'req-sec' },
    })
  })

  it('recusa origem fora da lista permitida, sem chamar nenhum serviço', async () => {
    const { service, http } = build()
    await expect(
      service.start('alice', { provider: 'spotify', origin: 'https://site-de-terceiros.example' }),
    ).rejects.toMatchObject({ code: 'integration.invalid_origin' })
    expect(http.calls).toHaveLength(0)
  })

  it('informa "não configurada" quando o segredo está vazio', async () => {
    const { service } = build({
      config: () => ({ ...CONFIG, spotify: { clientId: 'x', clientSecret: '' } }),
    })
    await expect(
      service.start('alice', { provider: 'spotify', origin: ORIGIN }),
    ).rejects.toMatchObject({
      code: 'integration.not_configured',
    })
  })
})

describe('conclusão da conexão', () => {
  it('Spotify: troca o código com o mesmo redirect_uri, guarda os tokens só no backend e devolve o status', async () => {
    const { service, memory, http } = build({
      routes: {
        'https://accounts.spotify.com/api/token': {
          body: JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 }),
        },
      },
    })
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    const status = await service.complete('alice', {
      provider: 'spotify',
      code: 'the-code',
      state: 'state-abc',
    })
    expect(status).toEqual({
      provider: 'spotify',
      connected: true,
      connectedAt: NOW.toISOString(),
      account: null,
      scopes: ['user-read-currently-playing', 'user-read-recently-played'],
      issue: null,
      lastSuccessAt: null,
      lastError: null,
    })
    const call = http.calls.at(-1)!
    expect(call.init.body).toContain(
      'redirect_uri=' + encodeURIComponent(`${ORIGIN}/integracoes/spotify/callback`),
    )
    expect(call.init.headers['Authorization']).toMatch(/^Basic /)
    expect(memory.connections.get('alice:spotify')?.secret).toMatchObject({
      accessToken: 'AT',
      refreshToken: 'RT',
    })
    // O status (cliente lê) não contém tokens.
    expect(JSON.stringify(memory.connections.get('alice:spotify')?.status)).not.toContain('AT')
  })

  it('Spotify: expires_in inválido usa uma hora e não derruba a conexão', async () => {
    const { service, memory } = build({
      routes: {
        'https://accounts.spotify.com/api/token': {
          body: JSON.stringify({ access_token: 'AT', expires_in: 'abc' }),
        },
      },
    })
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    const status = await service.complete('alice', {
      provider: 'spotify',
      code: 'c',
      state: 'state-abc',
    })
    expect(status).toMatchObject({ provider: 'spotify', connected: true })
    expect(memory.connections.get('alice:spotify')?.secret).toMatchObject({
      expiresAt: new Date(NOW.getTime() + 3600_000).toISOString(),
    })
  })

  it('recusa retorno de outro usuário sem consumir a autorização do dono', async () => {
    const { service, memory } = build({
      routes: {
        'https://accounts.spotify.com/api/token': { body: JSON.stringify({ access_token: 'AT' }) },
      },
    })
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    await expect(
      service.complete('bob', { provider: 'spotify', code: 'c', state: 'state-abc' }),
    ).rejects.toMatchObject({ code: 'integration.invalid_state' })
    expect(memory.pending.has('spotify_state-abc')).toBe(true)
    await expect(
      service.complete('alice', { provider: 'spotify', code: 'c', state: 'state-abc' }),
    ).resolves.toMatchObject({ provider: 'spotify', connected: true })
  })

  it('recusa autorização expirada', async () => {
    let clock = NOW
    const { service } = build({
      now: () => clock,
      routes: { 'https://accounts.spotify.com/api/token': { body: '{}' } },
    })
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    clock = new Date(NOW.getTime() + 11 * 60_000)
    await expect(
      service.complete('alice', { provider: 'spotify', code: 'c', state: 'state-abc' }),
    ).rejects.toMatchObject({ code: 'integration.expired' })
  })

  it('não aceita a mesma autorização duas vezes', async () => {
    const { service } = build({
      routes: {
        'https://accounts.spotify.com/api/token': {
          body: JSON.stringify({ access_token: 'AT' }),
        },
      },
    })
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    await service.complete('alice', { provider: 'spotify', code: 'c', state: 'state-abc' })
    await expect(
      service.complete('alice', { provider: 'spotify', code: 'c', state: 'state-abc' }),
    ).rejects.toBeInstanceOf(IntegrationError)
  })

  it('falha na troca não grava conexão e não expõe o código na mensagem', async () => {
    const { service, memory } = build({
      routes: { 'https://accounts.spotify.com/api/token': { ok: false, body: 'invalid_grant' } },
    })
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    const attempt = service.complete('alice', {
      provider: 'spotify',
      code: 'segredo-do-codigo',
      state: 'state-abc',
    })
    await expect(attempt).rejects.toMatchObject({ code: 'integration.exchange_failed' })
    await attempt.catch((error: Error) => expect(error.message).not.toContain('segredo-do-codigo'))
    expect(memory.connections.size).toBe(0)
  })

  it('Discogs: usa o segredo do token de requisição na assinatura e guarda o token de acesso', async () => {
    const { service, memory, http } = build({
      routes: {
        'https://api.discogs.com/oauth/request_token': {
          body: 'oauth_token=req-tok&oauth_token_secret=req-sec',
        },
        'https://api.discogs.com/oauth/access_token': {
          body: 'oauth_token=acc-tok&oauth_token_secret=acc-sec',
        },
      },
    })
    await service.start('alice', { provider: 'discogs', origin: ORIGIN })
    const status = await service.complete('alice', {
      provider: 'discogs',
      oauthToken: 'req-tok',
      oauthVerifier: 'verif',
    })
    expect(status.provider).toBe('discogs')
    expect(memory.connections.get('alice:discogs')?.secret).toEqual({
      accessToken: 'acc-tok',
      accessSecret: 'acc-sec',
    })
    const auth = http.calls.at(-1)!.init.headers['Authorization']!
    expect(auth).toContain('oauth_signature_method="PLAINTEXT"')
    expect(auth).toContain(`oauth_signature="${encodeURIComponent('dc-secret&req-sec')}"`)
    expect(auth).toContain('oauth_verifier="verif"')
    expect(http.calls.at(-1)!.init.headers['User-Agent']).toMatch(/^LifeOS/)
  })
})

describe('Discogs: busca por código de barras (ADR-114)', () => {
  const API = 'https://api.discogs.com/database/search'
  const RESULT = {
    id: 249504,
    title: 'Nirvana (2) - Hope - Live',
    year: '1987',
    label: ['Selo A', 'Selo A', 'Selo B'],
    catno: 'PB 41447',
    country: 'UK',
    format: ['Vinyl', 'LP'],
    genre: ['Rock'],
    style: ['Prog Rock'],
    thumb: 'https://i.discogs.com/capa.jpg',
  }

  async function connected(route: { status?: number; ok?: boolean; body: string }) {
    const built = build({ routes: { [API]: route } })
    await built.memory.store.saveConnection(
      'alice',
      { provider: 'discogs', connected: true, connectedAt: NOW.toISOString(), scopes: [] },
      { accessToken: 'acc-tok', accessSecret: 'acc-sec' },
    )
    return built
  }

  it('assina com o token guardado e devolve só os metadados, sem o token', async () => {
    const { service, http } = await connected({
      body: JSON.stringify({ results: [RESULT, { id: 'x', title: 'inválido' }, null] }),
    })
    const found = await service.discogsSearch('alice', '9780306406157')
    expect(found).toEqual({
      releases: [
        {
          id: 249504,
          title: 'Hope - Live',
          artist: 'Nirvana',
          year: 1987,
          label: 'Selo A',
          catalogNumber: 'PB 41447',
          country: 'UK',
          formats: ['Vinyl', 'LP'],
          genres: ['Rock'],
          styles: ['Prog Rock'],
        },
      ],
    })
    const call = http.calls[0]!
    expect(new URL(call.url).searchParams.get('barcode')).toBe('9780306406157')
    expect(call.url).not.toContain('acc-')
    expect(call.init.headers['Authorization']).toContain('oauth_token="acc-tok"')
    expect(call.init.headers['Authorization']).toContain(
      `oauth_signature="${encodeURIComponent('dc-secret&acc-sec')}"`,
    )
    expect(call.init.headers['User-Agent']).toMatch(/^LifeOS/)
  })

  it('sem conexão, não chama o Discogs; a conexão de outra conta não serve', async () => {
    const { service, http } = await connected({ body: '{"results":[]}' })
    await expect(service.discogsSearch('bob', '9780306406157')).rejects.toMatchObject({
      code: 'integration.not_connected',
      message: expect.stringContaining('Discogs'),
    })
    expect(http.calls).toHaveLength(0)
  })

  it.each([
    [{ status: 401, ok: false, body: '' }, 'integration.reauth', 'reauth'],
    [{ status: 429, ok: false, body: '' }, 'integration.rate_limited', 'rate_limited'],
    [{ status: 500, ok: false, body: '' }, 'integration.exchange_failed', 'unavailable'],
    [{ body: '<html>' }, 'integration.exchange_failed', 'unavailable'],
    [{ body: '{}' }, 'integration.exchange_failed', 'unavailable'],
  ])('falha %o vira erro explicado e fica no status', async (route, code, failure) => {
    const { service, memory } = await connected(route)
    await expect(service.discogsSearch('alice', '9780306406157')).rejects.toMatchObject({
      code,
      message: expect.stringContaining('Discogs'),
    })
    expect(memory.connections.get('alice:discogs')?.status).toMatchObject({
      lastError: { code: failure },
    })
  })
})

describe('ListenBrainz (ADR-050)', () => {
  const API = 'https://api.listenbrainz.org/1/user/ana/listens'
  const LISTENS_BODY = JSON.stringify({
    payload: {
      count: 1,
      user_id: 'ana',
      listens: [
        {
          listened_at: 1_700_000_000,
          track_metadata: {
            artist_name: 'Radiohead',
            track_name: 'Creep',
            release_name: 'Pablo Honey',
          },
        },
      ],
    },
  })

  it('conecta pelo nome de usuário, confere uma escuta e guarda só o status, sem segredo', async () => {
    const { service, memory, http } = build({ routes: { [API]: { body: LISTENS_BODY } } })
    const status = await service.connectListenBrainz('alice', { username: 'ana' })
    expect(status).toEqual({
      provider: 'listenbrainz',
      connected: true,
      connectedAt: NOW.toISOString(),
      scopes: [],
      issue: null,
      lastSuccessAt: NOW.toISOString(),
      lastError: null,
      account: 'ana',
    })
    expect(memory.connections.get('alice:listenbrainz')?.secret).toEqual({})
    expect(http.calls[0]?.url).toBe(`${API}?count=1`)
    expect(http.calls[0]?.init.headers['User-Agent']).toContain('LifeOS')
  })

  it('usuário inexistente não conecta e não grava nada', async () => {
    const { service, memory } = build({
      routes: { [API]: { status: 404, ok: false, body: '' } },
    })
    await expect(service.connectListenBrainz('alice', { username: 'ana' })).rejects.toMatchObject({
      code: 'integration.user_not_found',
    })
    expect(memory.connections.size).toBe(0)
  })

  it('resposta sem o envelope de escutas não conecta', async () => {
    const { service } = build({ routes: { [API]: { body: '{"code":200}' } } })
    await expect(service.connectListenBrainz('alice', { username: 'ana' })).rejects.toMatchObject({
      code: 'integration.exchange_failed',
    })
  })

  it('sem conexão, as escutas recentes vêm vazias e o serviço não é chamado', async () => {
    const { service, http } = build()
    expect(await service.listenBrainzRecent('alice')).toEqual({ username: null, listens: [] })
    expect(http.calls).toHaveLength(0)
  })

  it('com conexão, devolve as escutas recentes da conta conectada', async () => {
    const { service, memory, http } = build({ routes: { [API]: { body: LISTENS_BODY } } })
    await service.connectListenBrainz('alice', { username: 'ana' })
    const recent = await service.listenBrainzRecent('alice')
    expect(recent).toEqual({
      username: 'ana',
      listens: [
        {
          listenedAt: 1_700_000_000,
          artist: 'Radiohead',
          track: 'Creep',
          release: 'Pablo Honey',
          coverUrl: null,
        },
      ],
    })
    expect(http.calls.at(-1)?.url).toBe(`${API}?count=10`)
    expect(memory.connections.has('alice:spotify')).toBe(false)
  })

  it('paginação: com instante, pede a página anterior a ele', async () => {
    const { service, http } = build({ routes: { [API]: { body: LISTENS_BODY } } })
    await service.connectListenBrainz('alice', { username: 'ana' })
    await service.listenBrainzRecent('alice', { count: 20, before: 1_700_000_000 })
    expect(http.calls.at(-1)?.url).toBe(`${API}?count=20&max_ts=1700000000`)
  })

  it('falha de rede nas escutas vira falha de troca, sem expor a resposta', async () => {
    const { service, memory } = build({ routes: { [API]: { body: LISTENS_BODY } } })
    await service.connectListenBrainz('alice', { username: 'ana' })
    const failing = build({ routes: { [API]: { ok: false, body: 'segredo-interno' } } })
    failing.memory.connections.set(
      'alice:listenbrainz',
      memory.connections.get('alice:listenbrainz')!,
    )
    await expect(failing.service.listenBrainzRecent('alice')).rejects.toMatchObject({
      code: 'integration.exchange_failed',
    })
  })
})

// ---------- Spotify: reprodução, renovação, controle e desconexão (seção 3) ----------

const SPOTIFY_NOW = 'https://api.spotify.com/v1/me/player/currently-playing'
const SPOTIFY_RECENT = 'https://api.spotify.com/v1/me/player/recently-played'
const SPOTIFY_TOKEN = 'https://accounts.spotify.com/api/token'
const READ_SCOPES = ['user-read-currently-playing', 'user-read-recently-played']
const FUTURE = new Date(NOW.getTime() + 3_600_000).toISOString()
const PAST = new Date(NOW.getTime() - 1_000).toISOString()

const TRACK = {
  type: 'track',
  name: 'Creep',
  duration_ms: 238000,
  external_urls: { spotify: 'https://open.spotify.com/track/1' },
  artists: [{ name: 'Radiohead' }],
  album: {
    name: 'Pablo Honey',
    images: [
      { url: 'https://i.scdn.co/big', width: 640 },
      { url: 'https://i.scdn.co/mid', width: 300 },
      { url: 'https://i.scdn.co/small', width: 64 },
    ],
  },
}

function seedSpotify(
  memory: ReturnType<typeof build>['memory'],
  options: { scopes?: string[]; expiresAt?: string; issue?: 'reauth' | null } = {},
) {
  memory.connections.set('alice:spotify', {
    status: {
      provider: 'spotify',
      connected: true,
      connectedAt: NOW.toISOString(),
      account: null,
      scopes: options.scopes ?? [...READ_SCOPES],
      issue: options.issue ?? null,
    },
    secret: {
      accessToken: 'AT-OLD',
      refreshToken: 'RT',
      expiresAt: options.expiresAt ?? FUTURE,
    },
  })
}

describe('Spotify: estado da reprodução', () => {
  it('sem conexão, responde sem chamar o Spotify', async () => {
    const { service, http } = build()
    const playback = await service.spotifyPlayback('alice')
    expect(playback).toMatchObject({ connected: false, state: 'none', track: null })
    expect(http.calls).toHaveLength(0)
  })

  it('faixa tocando: estado "playing" com capa de tamanho próximo a 300 px e link', async () => {
    const { service, memory, http } = build({
      routes: {
        [SPOTIFY_NOW]: {
          body: JSON.stringify({ is_playing: true, progress_ms: 42000, item: TRACK }),
        },
      },
    })
    seedSpotify(memory)
    const playback = await service.spotifyPlayback('alice')
    expect(playback).toMatchObject({
      connected: true,
      state: 'playing',
      canControl: false,
      track: {
        name: 'Creep',
        artist: 'Radiohead',
        album: 'Pablo Honey',
        imageUrl: 'https://i.scdn.co/mid',
        url: 'https://open.spotify.com/track/1',
        durationMs: 238000,
        progressMs: 42000,
      },
    })
    expect(http.calls.map((call) => call.url)).toEqual([SPOTIFY_NOW])
    expect(http.calls[0]!.init.headers['Authorization']).toBe('Bearer AT-OLD')
  })

  describe('foto do artista (ADR-090)', () => {
    const ARTIST = 'https://api.spotify.com/v1/artists/4Z8W4fKeB5YxbusRsdQVPb'
    const link = 'https://open.spotify.com/artist/4Z8W4fKeB5YxbusRsdQVPb'
    const item = {
      ...TRACK,
      artists: [
        { id: '4Z8W4fKeB5YxbusRsdQVPb', name: 'Radiohead', external_urls: { spotify: link } },
        { name: 'Outra' },
      ],
    }
    const now = { body: JSON.stringify({ is_playing: true, item }) }

    it('vem do artista principal, com link, e não é buscada de novo a cada atualização', async () => {
      const images = [{ url: 'https://i.scdn.co/foto', width: 320 }]
      const { service, memory, http } = build({
        routes: { [SPOTIFY_NOW]: now, [ARTIST]: { body: JSON.stringify({ images }) } },
      })
      seedSpotify(memory)
      const first = await service.spotifyPlayback('alice')
      expect(first.track?.artist).toBe('Radiohead, Outra')
      expect(first.track?.mainArtist).toEqual({
        name: 'Radiohead',
        url: link,
        imageUrl: 'https://i.scdn.co/foto',
      })
      expect((await service.spotifyPlayback('alice')).track).toEqual(first.track)
      expect(http.calls.filter((call) => call.url === ARTIST)).toHaveLength(1)
    })

    it('recusada pelo Spotify, a reprodução continua, sem foto', async () => {
      const { service, memory } = build({
        routes: { [SPOTIFY_NOW]: now, [ARTIST]: { status: 429, body: '' } },
      })
      seedSpotify(memory)
      expect(await service.spotifyPlayback('alice')).toMatchObject({
        state: 'playing',
        track: { name: 'Creep', mainArtist: { name: 'Radiohead', imageUrl: null } },
      })
    })
  })

  it('faixa pausada: estado "paused", sem consultar o histórico', async () => {
    const { service, memory, http } = build({
      routes: { [SPOTIFY_NOW]: { body: JSON.stringify({ is_playing: false, item: TRACK }) } },
    })
    seedSpotify(memory)
    expect(await service.spotifyPlayback('alice')).toMatchObject({ state: 'paused' })
    expect(http.calls).toHaveLength(1)
  })

  it('nada tocando: mostra a última faixa do histórico como "last", nunca como ao vivo', async () => {
    const recent = JSON.stringify({
      items: [{ played_at: '2026-12-17T09:00:00.000Z', track: TRACK }],
    })
    const { service, memory } = build({
      routes: { [SPOTIFY_NOW]: { status: 204, body: '' }, [SPOTIFY_RECENT]: { body: recent } },
    })
    seedSpotify(memory)
    expect(await service.spotifyPlayback('alice')).toMatchObject({
      state: 'last',
      playedAt: '2026-12-17T09:00:00.000Z',
      track: { name: 'Creep' },
    })
  })

  it('sem reprodução nem histórico: "none"', async () => {
    const { service, memory } = build({
      routes: {
        [SPOTIFY_NOW]: { status: 204, body: '' },
        [SPOTIFY_RECENT]: { body: JSON.stringify({ items: [] }) },
      },
    })
    seedSpotify(memory)
    expect(await service.spotifyPlayback('alice')).toMatchObject({ state: 'none', track: null })
  })

  it('episódio de podcast não conta como faixa musical', async () => {
    const episode = { ...TRACK, type: 'episode' }
    const { service, memory } = build({
      routes: {
        [SPOTIFY_NOW]: { body: JSON.stringify({ is_playing: true, item: episode }) },
        [SPOTIFY_RECENT]: { body: JSON.stringify({ items: [] }) },
      },
    })
    seedSpotify(memory)
    expect(await service.spotifyPlayback('alice')).toMatchObject({ state: 'none' })
  })

  it('conexão sem o escopo de leitura marca "scope" para reconectar, sem chamar o Spotify', async () => {
    const { service, memory, http } = build()
    seedSpotify(memory, { scopes: [] })
    expect(await service.spotifyPlayback('alice')).toMatchObject({
      connected: true,
      issue: 'scope',
    })
    expect(http.calls).toHaveLength(0)
  })

  it('limite de chamadas do Spotify vira erro de limite, sem tentar de novo', async () => {
    const { service, memory } = build({
      routes: { [SPOTIFY_NOW]: { ok: false, status: 429, body: '' } },
    })
    seedSpotify(memory)
    await expect(service.spotifyPlayback('alice')).rejects.toMatchObject({
      code: 'integration.rate_limited',
    })
  })
})

describe('Spotify: pausa pedida em um 429 (LIFE-24)', () => {
  const PLAYING = { body: JSON.stringify({ is_playing: true, item: TRACK }) }
  const LIMITED = { ok: false, status: 429, body: '', retryAfter: '120' }

  function clocked(routes: Parameters<typeof fakeFetch>[0], expiresAt?: string) {
    const clock = { now: NOW }
    const built = build({ routes, now: () => clock.now })
    seedSpotify(built.memory, {
      scopes: [...READ_SCOPES, 'user-modify-playback-state'],
      ...(expiresAt ? { expiresAt } : {}),
    })
    built.memory.connections.set('bob:spotify', built.memory.connections.get('alice:spotify')!)
    const at = (seconds: number) => (clock.now = new Date(NOW.getTime() + seconds * 1000))
    return { ...built, at, clock }
  }
  const limited = { code: 'integration.rate_limited' }

  it('nenhuma operação, de nenhuma conta, chama o Spotify antes do prazo', async () => {
    const routes: Parameters<typeof fakeFetch>[0] = { [SPOTIFY_NOW]: LIMITED }
    const { service, http, at } = clocked(routes)
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    await expect(service.spotifyPlayback('alice')).rejects.toMatchObject({
      ...limited,
      message: expect.stringContaining('cerca de 2 min') as string,
    })
    routes[SPOTIFY_NOW] = PLAYING
    at(119)
    await expect(service.spotifyPlayback('alice')).rejects.toMatchObject(limited)
    await expect(service.spotifyPlayback('bob')).rejects.toMatchObject(limited)
    await expect(service.spotifyRecent('alice', {})).rejects.toMatchObject(limited)
    await expect(service.spotifyControl('alice', { action: 'play' })).rejects.toMatchObject(limited)
    await expect(
      service.complete('alice', { provider: 'spotify', code: 'c', state: 'state-abc' }),
    ).rejects.toMatchObject(limited)
    expect(http.calls).toHaveLength(1)
    at(120)
    expect(await service.spotifyPlayback('alice')).toMatchObject({ state: 'playing' })
    expect(http.calls).toHaveLength(2)
  })

  it('a pausa vale também em outra instância da função', async () => {
    const { service, memory, http, clock, at } = clocked({ [SPOTIFY_NOW]: LIMITED })
    await expect(service.spotifyPlayback('alice')).rejects.toMatchObject(limited)
    expect(memory.pauses.get('spotify')).toBe('2026-12-17T10:02:00.000Z')
    const other = build({ store: memory.store, fetch: http.fetch, now: () => clock.now })
    at(60)
    await expect(other.service.spotifyPlayback('alice')).rejects.toMatchObject(limited)
    expect(http.calls).toHaveLength(1)
  })

  it('sem Retry-After válido, espera 30 segundos', async () => {
    for (const retryAfter of [undefined, 'amanhã', '-5']) {
      const { service, memory } = clocked({
        [SPOTIFY_NOW]: { ok: false, status: 429, body: '', ...(retryAfter ? { retryAfter } : {}) },
      })
      await expect(service.spotifyPlayback('alice')).rejects.toMatchObject(limited)
      expect(memory.pauses.get('spotify')).toBe('2026-12-17T10:00:30.000Z')
    }
  })

  it('429 na renovação do token pausa, sem pedir para conectar de novo', async () => {
    const { service, memory, http } = clocked({ [SPOTIFY_TOKEN]: LIMITED }, PAST)
    await expect(service.spotifyPlayback('alice')).rejects.toMatchObject(limited)
    await expect(service.spotifyPlayback('alice')).rejects.toMatchObject(limited)
    expect(http.calls).toHaveLength(1)
    expect(memory.connections.get('alice:spotify')?.status).toMatchObject({ issue: null })
  })
})

describe('Spotify: memória curta por conta (LIFE-24)', () => {
  const playing = (name: string) => ({
    body: JSON.stringify({ is_playing: true, item: { ...TRACK, name } }),
  })

  it('serve só a mesma conta e a mesma conexão, por 15 segundos', async () => {
    const routes: Parameters<typeof fakeFetch>[0] = { [SPOTIFY_NOW]: playing('Uma') }
    let now = NOW
    const { service, memory, http } = build({ routes, now: () => now })
    seedSpotify(memory)
    const connection = memory.connections.get('alice:spotify')!
    memory.connections.set('bob:spotify', connection)
    const nameFor = async (uid: string) => (await service.spotifyPlayback(uid)).track?.name

    expect(await nameFor('alice')).toBe('Uma')
    routes[SPOTIFY_NOW] = playing('Duas')
    expect(await nameFor('alice')).toBe('Uma')
    expect(http.calls).toHaveLength(1)
    expect(await nameFor('bob')).toBe('Duas')

    // Outra conta do Spotify na mesma pessoa.
    memory.connections.set('alice:spotify', {
      ...connection,
      status: { ...(connection.status as object), connectedAt: '2026-12-17T10:00:01.000Z' },
    })
    expect(await nameFor('alice')).toBe('Duas')
    routes[SPOTIFY_NOW] = playing('Três')
    now = new Date(NOW.getTime() + 15_000)
    expect(await nameFor('alice')).toBe('Três')
  })

  it('desconectar não deixa a última leitura para trás', async () => {
    const { service, memory } = build({ routes: { [SPOTIFY_NOW]: playing('Uma') } })
    seedSpotify(memory)
    await service.spotifyPlayback('alice')
    await service.disconnect('alice', { provider: 'spotify' })
    expect(await service.spotifyPlayback('alice')).toMatchObject({ connected: false, track: null })
  })

  it('depois de um comando, mostra o estado novo, e não o guardado', async () => {
    const routes: Parameters<typeof fakeFetch>[0] = {
      [SPOTIFY_NOW]: playing('Uma'),
      'https://api.spotify.com/v1/me/player/next': { status: 204, body: '' },
    }
    const { service, memory } = build({ routes })
    seedSpotify(memory, { scopes: [...READ_SCOPES, 'user-modify-playback-state'] })
    await service.spotifyPlayback('alice')
    routes[SPOTIFY_NOW] = playing('Duas')
    await service.spotifyControl('alice', { action: 'next' })
    expect((await service.spotifyPlayback('alice')).track?.name).toBe('Duas')
  })
})

describe('Spotify: renovação do token no backend', () => {
  it('token perto de expirar é renovado com o refresh token, e o novo valor é guardado', async () => {
    const { service, memory, http } = build({
      routes: {
        [SPOTIFY_TOKEN]: {
          body: JSON.stringify({
            access_token: 'AT-NEW',
            expires_in: 3600,
            scope: READ_SCOPES.join(' '),
          }),
        },
        [SPOTIFY_NOW]: { status: 204, body: '' },
        [SPOTIFY_RECENT]: { body: JSON.stringify({ items: [] }) },
      },
    })
    seedSpotify(memory, { expiresAt: PAST })
    await service.spotifyPlayback('alice')
    const refresh = http.calls[0]!
    expect(refresh.url).toBe(SPOTIFY_TOKEN)
    expect(refresh.init.body).toContain('grant_type=refresh_token')
    expect(refresh.init.body).toContain('refresh_token=RT')
    expect(http.calls[1]!.init.headers['Authorization']).toBe('Bearer AT-NEW')
    expect(memory.connections.get('alice:spotify')?.secret).toMatchObject({
      accessToken: 'AT-NEW',
      refreshToken: 'RT',
    })
  })

  it('renovação recusada (invalid_grant) marca a conexão para reconectar e não chama o Spotify de novo', async () => {
    const { service, memory, http } = build({
      routes: {
        [SPOTIFY_TOKEN]: { ok: false, status: 400, body: '{"error":"invalid_grant"}' },
      },
    })
    seedSpotify(memory, { expiresAt: PAST })
    expect(await service.spotifyPlayback('alice')).toMatchObject({
      connected: true,
      issue: 'reauth',
    })
    expect(memory.connections.get('alice:spotify')?.status).toMatchObject({ issue: 'reauth' })
    expect(await service.spotifyPlayback('alice')).toMatchObject({ issue: 'reauth' })
    expect(http.calls.filter((call) => call.url === SPOTIFY_TOKEN)).toHaveLength(1)
  })
})

describe('Spotify: comandos de reprodução', () => {
  const PLAY_URL = 'https://api.spotify.com/v1/me/player/play'
  const NEXT_URL = 'https://api.spotify.com/v1/me/player/next'
  const CONTROL = ['user-modify-playback-state']

  it('play no dispositivo ativo, depois confere o estado', async () => {
    const { service, memory, http } = build({
      routes: {
        [PLAY_URL]: { status: 204, body: '' },
        [SPOTIFY_NOW]: { body: JSON.stringify({ is_playing: true, item: TRACK }) },
      },
    })
    seedSpotify(memory, { scopes: [...READ_SCOPES, ...CONTROL] })
    const playback = await service.spotifyControl('alice', { action: 'play' })
    expect(http.calls[0]).toMatchObject({ url: PLAY_URL, init: { method: 'PUT' } })
    expect(http.calls[1]!.url).toBe(SPOTIFY_NOW)
    expect(playback).toMatchObject({ state: 'playing', canControl: true })
  })

  it('play com faixa pede só essa faixa; sem faixa, não envia corpo (LIFE-76)', async () => {
    const { service, memory, http } = build({
      routes: {
        [PLAY_URL]: { status: 204, body: '' },
        [SPOTIFY_NOW]: { body: JSON.stringify({ is_playing: true, item: TRACK }) },
      },
    })
    seedSpotify(memory, { scopes: [...READ_SCOPES, ...CONTROL] })
    const trackId = '4uLU6hMCjMI75M1A2tKUQC'
    await service.spotifyControl('alice', { action: 'play', trackId })
    expect(JSON.parse(http.calls[0]!.init?.body as string)).toEqual({
      uris: [`spotify:track:${trackId}`],
    })
    await service.spotifyControl('alice', { action: 'play' })
    const resume = http.calls.filter((call) => call.url === PLAY_URL)[1]!
    expect(resume.init?.body).toBeUndefined()
  })

  it('próxima faixa usa POST', async () => {
    const { service, memory, http } = build({
      routes: {
        [NEXT_URL]: { status: 204, body: '' },
        [SPOTIFY_NOW]: { status: 204, body: '' },
        [SPOTIFY_RECENT]: { body: JSON.stringify({ items: [] }) },
      },
    })
    seedSpotify(memory, { scopes: [...READ_SCOPES, ...CONTROL] })
    await service.spotifyControl('alice', { action: 'next' })
    expect(http.calls[0]).toMatchObject({ url: NEXT_URL, init: { method: 'POST' } })
  })

  it('sem dispositivo ativo (404) vira erro próprio', async () => {
    const { service, memory } = build({
      routes: { [PLAY_URL]: { ok: false, status: 404, body: '' } },
    })
    seedSpotify(memory, { scopes: [...READ_SCOPES, ...CONTROL] })
    await expect(service.spotifyControl('alice', { action: 'play' })).rejects.toMatchObject({
      code: 'integration.no_device',
    })
  })

  it('sem Premium (403) vira erro de Premium', async () => {
    const { service, memory } = build({
      routes: { [PLAY_URL]: { ok: false, status: 403, body: '' } },
    })
    seedSpotify(memory, { scopes: [...READ_SCOPES, ...CONTROL] })
    await expect(service.spotifyControl('alice', { action: 'play' })).rejects.toMatchObject({
      code: 'integration.premium_required',
    })
  })

  it('sem a permissão de controle, não chama o Spotify', async () => {
    const { service, memory, http } = build()
    seedSpotify(memory)
    await expect(service.spotifyControl('alice', { action: 'pause' })).rejects.toMatchObject({
      code: 'integration.scope_missing',
    })
    expect(http.calls).toHaveLength(0)
  })

  it('pedir controle soma o escopo aos já concedidos, sem apagar a leitura', async () => {
    const { service, memory } = build({ routes: {} })
    seedSpotify(memory)
    const { url } = await service.start('alice', {
      provider: 'spotify',
      origin: ORIGIN,
      access: 'control',
    })
    const scope = new URL(url).searchParams.get('scope')?.split(' ') ?? []
    expect(scope).toEqual(expect.arrayContaining([...READ_SCOPES, ...CONTROL]))
  })
})

describe('desconexão', () => {
  it('apaga o status e os tokens do backend', async () => {
    const { service, memory } = build()
    seedSpotify(memory)
    await service.disconnect('alice', { provider: 'spotify' })
    expect(memory.connections.has('alice:spotify')).toBe(false)
    expect(await service.spotifyPlayback('alice')).toMatchObject({ connected: false })
  })
})

describe('Spotify: faixas recentes', () => {
  it('lista as faixas mais novas primeiro e ignora episódios', async () => {
    const body = JSON.stringify({
      items: [
        { played_at: '2026-12-17T09:30:00.000Z', track: TRACK },
        { played_at: '2026-12-17T09:20:00.000Z', track: { ...TRACK, type: 'episode' } },
        { played_at: '2026-12-17T09:10:00.000Z', track: { ...TRACK, name: 'Karma Police' } },
      ],
    })
    const { service, memory, http } = build({ routes: { [SPOTIFY_RECENT]: { body } } })
    seedSpotify(memory)
    const recent = await service.spotifyRecent('alice', { count: 5 })
    expect(recent.items.map((item) => item.track.name)).toEqual(['Creep', 'Karma Police'])
    expect(recent.items[0]!.playedAt).toBe('2026-12-17T09:30:00.000Z')
    expect(http.calls[0]!.url).toBe(`${SPOTIFY_RECENT}?limit=5`)
  })

  it('sem conexão, responde vazio sem chamar o Spotify; sem permissão, marca "scope"', async () => {
    const { service, memory, http } = build()
    expect(await service.spotifyRecent('alice', { count: 10 })).toEqual({
      connected: false,
      items: [],
      issue: null,
    })
    seedSpotify(memory, { scopes: [] })
    expect(await service.spotifyRecent('alice', { count: 10 })).toMatchObject({ issue: 'scope' })
    expect(http.calls).toHaveLength(0)
  })
})

describe('última atualização e erro da conexão (ADR-088)', () => {
  const LISTENS = 'https://api.listenbrainz.org/1/user/'
  const EMPTY = JSON.stringify({ payload: { listens: [] } })
  const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000)
  const spotifyStatus = (memory: ReturnType<typeof build>['memory']) =>
    memory.connections.get('alice:spotify')?.status

  it('leitura certa grava o instante, e só volta a gravar depois de 5 minutos', async () => {
    let now = NOW
    const { service, memory } = build({
      now: () => now,
      routes: { [SPOTIFY_NOW]: { body: JSON.stringify({ is_playing: true, item: TRACK }) } },
    })
    seedSpotify(memory)
    await service.spotifyPlayback('alice')
    expect(spotifyStatus(memory)).toMatchObject({ lastSuccessAt: NOW.toISOString() })
    now = minutes(4)
    await service.spotifyPlayback('alice')
    expect(spotifyStatus(memory)).toMatchObject({ lastSuccessAt: NOW.toISOString() })
    now = minutes(5)
    await service.spotifyPlayback('alice')
    expect(spotifyStatus(memory)).toMatchObject({ lastSuccessAt: now.toISOString() })
  })

  it('acesso revogado no Spotify (401) fica gravado; a leitura seguinte que dá certo limpa', async () => {
    const routes: Parameters<typeof fakeFetch>[0] = {
      [SPOTIFY_NOW]: { ok: false, status: 401, body: '' },
    }
    const { service, memory } = build({ routes })
    seedSpotify(memory)
    expect(await service.spotifyPlayback('alice')).toMatchObject({ issue: 'reauth' })
    expect(spotifyStatus(memory)).toMatchObject({
      lastError: { code: 'reauth', at: NOW.toISOString() },
    })
    routes[SPOTIFY_NOW] = { body: JSON.stringify({ is_playing: true, item: TRACK }) }
    await service.spotifyPlayback('alice')
    expect(spotifyStatus(memory)).toMatchObject({ lastError: null })
  })

  it('falta de Premium é do comando, não da conexão', async () => {
    const { service, memory } = build({
      routes: {
        'https://api.spotify.com/v1/me/player/play': { ok: false, status: 403, body: '' },
      },
    })
    seedSpotify(memory, { scopes: [...READ_SCOPES, 'user-modify-playback-state'] })
    await expect(service.spotifyControl('alice', { action: 'play' })).rejects.toMatchObject({
      code: 'integration.premium_required',
    })
    expect(spotifyStatus(memory)).not.toHaveProperty('lastError')
  })

  it('ListenBrainz fora do ar mantém a última atualização e guarda o erro', async () => {
    const routes: Parameters<typeof fakeFetch>[0] = { [LISTENS]: { body: EMPTY } }
    const { service, memory } = build({ routes })
    await service.connectListenBrainz('alice', { username: 'ana' })
    delete routes[LISTENS]
    await expect(service.listenBrainzRecent('alice')).rejects.toMatchObject({
      code: 'integration.exchange_failed',
    })
    expect(memory.connections.get('alice:listenbrainz')?.status).toMatchObject({
      lastSuccessAt: NOW.toISOString(),
      lastError: { code: 'unavailable' },
    })
  })

  it('troca de conta: resposta atrasada da conta antiga não altera a nova', async () => {
    let now = NOW
    let release = () => {}
    const waiting = new Promise<void>((resolve) => (release = resolve))
    const { service, memory } = build({
      now: () => now,
      fetch: async (url) => {
        if (url.includes('/ana/') && url.endsWith('count=10')) {
          await waiting
          return { ok: false, status: 404, text: async () => '' }
        }
        return { ok: true, status: 200, text: async () => EMPTY }
      },
    })
    await service.connectListenBrainz('alice', { username: 'ana' })
    const late = service.listenBrainzRecent('alice')
    now = minutes(1)
    await service.connectListenBrainz('alice', { username: 'bia' })
    release()
    await expect(late).rejects.toMatchObject({ code: 'integration.user_not_found' })
    expect(memory.connections.get('alice:listenbrainz')?.status).toMatchObject({
      account: 'bia',
      lastSuccessAt: now.toISOString(),
      lastError: null,
    })
  })

  it('desconectar durante a renovação não recria a conexão nem os tokens', async () => {
    const memory = memoryStore()
    const { service } = build({
      store: memory.store,
      fetch: async (url) => {
        if (url === SPOTIFY_TOKEN) {
          await memory.store.deleteConnection('alice', 'spotify')
          const body = JSON.stringify({ access_token: 'AT-NEW', expires_in: 3600 })
          return { ok: true, status: 200, text: async () => body }
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ items: [] }) }
      },
    })
    seedSpotify(memory as ReturnType<typeof build>['memory'], { expiresAt: PAST })
    await service.spotifyPlayback('alice')
    expect(memory.connections.size).toBe(0)
  })
})

describe('Google Calendar (LIFE-42)', () => {
  const EVENTS = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  const TOKEN = 'https://oauth2.googleapis.com/token'
  const REVOKE = 'https://oauth2.googleapis.com/revoke'
  const timed = (id: string, day: string, extra: object = {}) => ({
    id,
    status: 'confirmed',
    summary: `Evento ${id}`,
    start: { dateTime: `${day}T10:00:00+01:00` },
    end: { dateTime: `${day}T11:00:00+01:00` },
    ...extra,
  })
  const page = (items: object[], rest: object = { nextSyncToken: 'sync-1' }) => ({
    body: JSON.stringify({ summary: 'ana@example.com', items, ...rest }),
  })
  const token = (extra: object = {}) => ({
    body: JSON.stringify({
      access_token: 'AT',
      refresh_token: 'RT',
      expires_in: 3600,
      scope: GOOGLE_CALENDAR_SCOPE,
      ...extra,
    }),
  })

  /** Conta conectada pelo fluxo real, com as rotas trocáveis durante o teste. */
  async function connected(routes: Parameters<typeof fakeFetch>[0] = {}) {
    const table: Parameters<typeof fakeFetch>[0] = {
      [TOKEN]: token(),
      [REVOKE]: { body: '' },
      ...routes,
    }
    const clock = { now: NOW }
    const built = build({ routes: table, now: () => clock.now })
    await built.service.start('alice', {
      provider: 'google-calendar',
      origin: ORIGIN,
      access: 'read',
    })
    await built.service.complete('alice', {
      provider: 'google-calendar',
      code: 'c',
      state: 'state-abc',
    })
    const secret = () => built.memory.connections.get('alice:google-calendar')?.secret
    const status = () => built.memory.connections.get('alice:google-calendar')?.status
    const reads = () => built.http.calls.filter((call) => call.url.startsWith(EVENTS))
    return { ...built, table, clock, secret, status, reads }
  }

  it('pede só o escopo de leitura das agendas próprias, com acesso contínuo', async () => {
    const { service } = build()
    const { url } = await service.start('alice', {
      provider: 'google-calendar',
      origin: ORIGIN,
      access: 'read',
    })
    const query = new URL(url).searchParams
    expect(query.get('scope')).toBe(GOOGLE_CALENDAR_SCOPE)
    expect(query.get('access_type')).toBe('offline')
    expect(query.get('redirect_uri')).toBe(`${ORIGIN}/integracoes/google-calendar/callback`)
  })

  it('permissão desmarcada no Google não conecta e devolve o acesso', async () => {
    const attempt = connected({ [TOKEN]: token({ scope: 'openid' }) })
    await expect(attempt).rejects.toMatchObject({ code: 'integration.scope_missing' })
  })

  it('primeira leitura traz o período; a seguinte, só o que mudou, sem repetir o período', async () => {
    const { service, table, memory, reads, secret, status } = await connected({
      [EVENTS]: page([timed('a', '2026-12-20'), timed('b', '2026-12-21')]),
    })
    await service.googleCalendarSync('alice')
    expect([...memory.copiedEvents.keys()]).toEqual(['a', 'b'])
    expect(status()).toMatchObject({ account: 'ana@example.com' })
    const first = new URL(reads()[0]!.url).searchParams
    expect(first.get('timeMin')).toBe('2026-11-16T10:00:00.000Z')
    expect(first.has('syncToken')).toBe(false)

    table[EVENTS] = page([{ id: 'a', status: 'cancelled' }, timed('c', '2026-12-22')], {
      nextSyncToken: 'sync-2',
    })
    await service.googleCalendarSync('alice')
    expect([...memory.copiedEvents.keys()]).toEqual(['b', 'c'])
    const second = new URL(reads()[1]!.url).searchParams
    expect(second.get('syncToken')).toBe('sync-1')
    expect(second.has('timeMin') || second.has('timeMax')).toBe(false)
    expect(secret()).toMatchObject({ syncToken: 'sync-2' })
  })

  it('segue as páginas até o fim antes de guardar o ponto de sincronização', async () => {
    const { service, memory, reads } = await connected({
      [`${EVENTS}?`]: page([timed('a', '2026-12-20')], { nextPageToken: 'p2' }),
    })
    // Sem fim: a leitura desiste e nada é gravado.
    await expect(service.googleCalendarSync('alice')).rejects.toMatchObject({
      code: 'integration.exchange_failed',
    })
    expect(new URL(reads()[1]!.url).searchParams.get('pageToken')).toBe('p2')
    expect(reads()).toHaveLength(20)
    expect(memory.copiedEvents.size).toBe(0)
  })

  it('ponto de sincronização vencido (410) e período antigo releem tudo e apagam o que sobrou', async () => {
    const { service, table, memory, reads, clock } = await connected({
      [EVENTS]: page([timed('a', '2026-12-20')]),
    })
    await service.googleCalendarSync('alice')
    // Só a chamada com syncToken é recusada; a rota mais específica vem primeiro.
    const previous = table[EVENTS]!
    delete table[EVENTS]
    Object.assign(table, {
      [reads()[0]!.url.split('&timeMin')[0] + '&syncToken']: { status: 410, ok: false, body: '{}' },
      [EVENTS]: page([timed('b', '2026-12-21')]),
    })
    await service.googleCalendarSync('alice')
    expect([...memory.copiedEvents.keys()]).toEqual(['b'])

    Object.assign(table, { [EVENTS]: previous })
    clock.now = new Date(NOW.getTime() + 31 * 86_400_000)
    await service.googleCalendarSync('alice')
    expect([...memory.copiedEvents.keys()]).toEqual(['a'])
    expect(new URL(reads().at(-1)!.url).searchParams.get('timeMin')).toBe(
      '2026-12-17T10:00:00.000Z',
    )
  })

  it('renova o token vencido; acesso revogado pede nova conexão, falha do cliente não', async () => {
    const { service, table, clock, secret, status } = await connected({ [EVENTS]: page([]) })
    clock.now = new Date(NOW.getTime() + 2 * 3_600_000)
    table[TOKEN] = { ok: false, status: 401, body: '{"error":"invalid_client"}' }
    await expect(service.googleCalendarSync('alice')).rejects.toMatchObject({
      code: 'integration.exchange_failed',
    })
    expect(status()).toMatchObject({ issue: null })

    table[TOKEN] = { body: '{"access_token":"AT2","expires_in":3600}' }
    await service.googleCalendarSync('alice')
    expect(secret()).toMatchObject({ accessToken: 'AT2', refreshToken: 'RT' })

    clock.now = new Date(NOW.getTime() + 5 * 3_600_000)
    table[TOKEN] = { ok: false, status: 400, body: '{"error":"invalid_grant"}' }
    await expect(service.googleCalendarSync('alice')).rejects.toMatchObject({
      code: 'integration.reauth',
    })
    expect(status()).toMatchObject({ issue: 'reauth' })
  })

  it('limite de uso do Google vem como 403 e vira aviso de esperar', async () => {
    const { service, status } = await connected({
      [EVENTS]: { ok: false, status: 403, body: '{"reason":"rateLimitExceeded"}' },
    })
    await expect(service.googleCalendarSync('alice')).rejects.toMatchObject({
      code: 'integration.rate_limited',
    })
    expect(status()).toMatchObject({ lastError: { code: 'rate_limited' } })
  })

  it('desconectar revoga no Google e apaga conexão, tokens e eventos, mesmo se a revogação falhar', async () => {
    for (const revoked of [true, false]) {
      const { service, memory, http } = await connected({
        [EVENTS]: page([timed('a', '2026-12-20')]),
        [REVOKE]: { ok: revoked, body: '' },
      })
      await service.googleCalendarSync('alice')
      await service.disconnect('alice', { provider: 'google-calendar' })
      expect(http.calls.find((call) => call.url === REVOKE)?.init.body).toBe('token=RT')
      expect(memory.connections.size).toBe(0)
      expect(memory.copiedEvents.size).toBe(0)
      expect(await service.googleCalendarSync('alice')).toEqual({ connected: false })
    }
  })
})

describe('iCloud: leitura de eventos (ADR-143)', () => {
  const ROOT = 'https://caldav.icloud.com/'
  const HOST = 'https://p01-caldav.icloud.com'
  const PASSWORD = 'abcd-efgh-ijkl-mnop'
  const ok = (prop: string, href = '/') =>
    `<response><href>${href}</href><propstat><prop>${prop}</prop><status>HTTP/1.1 200 OK</status></propstat></response>`
  const multi = (...items: string[]) => ({
    status: 207,
    body: `<multistatus xmlns="DAV:">${items.join('')}</multistatus>`,
  })
  const calendars = (tag: string) =>
    multi(
      ok(`<resourcetype><calendar/></resourcetype><getctag>${tag}</getctag>`, '/1/calendars/casa/'),
    )
  const report = (...uids: string[]) =>
    multi(
      ...uids.map((uid) =>
        ok(
          `<calendar-data>BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:${uid}\nSUMMARY:${uid}\nDTSTART:20261220T100000Z\nDTEND:20261220T110000Z\nEND:VEVENT\nEND:VCALENDAR</calendar-data>`,
        ),
      ),
    )
  // A ordem importa: a rota usada é a primeira que é prefixo do endereço.
  const routes = () => ({
    [ROOT]: multi(
      ok('<current-user-principal><href>/1/principal/</href></current-user-principal>'),
    ),
    [`${HOST}/1/calendars/casa/`]: report('dentista'),
    [`${HOST}/1/calendars/`]: calendars('t1'),
  })
  const home = multi(
    ok(`<calendar-home-set><href>${HOST}:443/1/calendars/</href></calendar-home-set>`),
  )

  async function connected() {
    const table: Record<string, { status: number; body: string }> = {
      [`${ROOT}1/principal/`]: home,
      ...routes(),
    }
    const built = build({ routes: table })
    await built.service.connectICloud('alice', { email: 'ana@icloud.com', password: PASSWORD })
    const found = () => built.memory.connections.get('alice:icloud')
    const titles = () => [...built.memory.copiedEvents.values()].map((event) => event.title)
    return { ...built, table, found, titles }
  }

  it('conecta e guarda a senha só cifrada; o pedido não segue redirecionamento', async () => {
    const { found, http } = await connected()
    expect(found()?.status).toMatchObject({ provider: 'icloud', account: 'ana@icloud.com' })
    const stored = JSON.stringify(found())
    expect(stored).not.toContain(PASSWORD)
    expect(stored).not.toContain(Buffer.from(PASSWORD).toString('base64'))
    const basic = `Basic ${Buffer.from(`ana@icloud.com:${PASSWORD}`).toString('base64')}`
    for (const call of http.calls) {
      expect(call.init).toMatchObject({ redirect: 'manual', headers: { Authorization: basic } })
    }
  })

  it('senha recusada ou chave ausente não grava nada', async () => {
    const input = { email: 'ana@icloud.com', password: PASSWORD }
    const denied = build({ routes: { [ROOT]: { ok: false, status: 401, body: '' } } })
    await expect(denied.service.connectICloud('alice', input)).rejects.toMatchObject({
      code: 'integration.invalid_credentials',
    })
    const unset = build({ config: () => ({ ...CONFIG, icloud: { credentialKey: '' } }) })
    await expect(unset.service.connectICloud('alice', input)).rejects.toMatchObject({
      code: 'integration.not_configured',
    })
    expect(unset.http.calls).toEqual([])
    expect(denied.memory.connections.size + unset.memory.connections.size).toBe(0)
  })

  it('copia os eventos, para na lista se nada mudou e apaga o que saiu', async () => {
    const { service, table, titles, http } = await connected()
    await service.icloudSync('alice', 'Europe/Lisbon')
    expect(titles()).toEqual(['dentista'])

    const before = http.calls.length
    await service.icloudSync('alice', 'Europe/Lisbon')
    expect(http.calls.length - before).toBe(1)

    table[`${HOST}/1/calendars/`] = calendars('t2')
    table[`${HOST}/1/calendars/casa/`] = report('escola')
    await service.icloudSync('alice', 'Europe/Lisbon')
    expect(titles()).toEqual(['escola'])
  })

  it('falha no meio não apaga a cópia nem avança o ponto de leitura', async () => {
    const { service, table, titles } = await connected()
    await service.icloudSync('alice', 'UTC')
    table[`${HOST}/1/calendars/`] = calendars('t2')
    table[`${HOST}/1/calendars/casa/`] = { status: 503, body: '' }
    await expect(service.icloudSync('alice', 'UTC')).rejects.toMatchObject({
      code: 'integration.rate_limited',
    })
    expect(titles()).toEqual(['dentista'])
    table[`${HOST}/1/calendars/casa/`] = report('escola')
    await service.icloudSync('alice', 'UTC')
    expect(titles()).toEqual(['escola'])
  })

  it('senha revogada pede nova conexão e não é tentada de novo', async () => {
    const { service, table, found, http } = await connected()
    table[`${HOST}/1/calendars/`] = { status: 401, body: '' }
    const expired = { code: 'integration.reauth' }
    await expect(service.icloudSync('alice', 'UTC')).rejects.toMatchObject(expired)
    expect(found()?.status).toMatchObject({ issue: 'reauth' })
    const before = http.calls.length
    await expect(service.icloudSync('alice', 'UTC')).rejects.toMatchObject(expired)
    expect(http.calls.length).toBe(before)
  })

  it('desconectar apaga a senha e os eventos', async () => {
    const { service, memory } = await connected()
    await service.icloudSync('alice', 'UTC')
    await service.disconnect('alice', { provider: 'icloud' })
    expect(memory.connections.size + memory.copiedEvents.size).toBe(0)
    expect(await service.icloudSync('alice', 'UTC')).toEqual({ connected: false })
  })
})

describe('GitHub: issues e PRs, só leitura (ADR-146)', () => {
  const AUTH = 'https://github.com/login/oauth/access_token'
  const API = 'https://api.github.com'
  type Reply = { status?: number; body?: unknown; headers?: Record<string, string> }

  const item = (number: number, extra: object = {}) => ({
    number,
    title: `Item ${number}`,
    html_url: `https://github.com/ana/app/issues/${number}`,
    updated_at: `2026-12-0${number}T10:00:00Z`,
    user: { login: 'ana' },
    ...extra,
  })

  /** Respostas por endereço, trocáveis durante o teste. */
  function setup(first: Record<string, Reply | (() => Reply)> = {}) {
    const replies: Record<string, Reply | (() => Reply)> = {
      [AUTH]: {
        body: { access_token: 'gh-1', refresh_token: 'rt-1', expires_in: 28800, scope: 'repo' },
      },
      [`${API}/user/repos`]: { body: [] },
      [`${API}/user`]: { body: { login: 'ana' } },
      [`${API}/applications/gh-client/grant`]: { status: 204 },
      ...first,
    }
    const calls: { url: string; method: string; headers: Record<string, string>; body?: string }[] =
      []
    let clock = NOW
    const built = build({
      now: () => clock,
      fetch: async (url, init) => {
        calls.push({ url, ...init })
        const key = Object.keys(replies).find((prefix) => url.startsWith(prefix))
        if (!key) throw new Error(`rota inesperada: ${url}`)
        const route = replies[key]!
        const { status = 200, body, headers = {} } = typeof route === 'function' ? route() : route
        return {
          ok: status < 400,
          status,
          headers: { get: (name) => headers[name.toLowerCase()] ?? null },
          text: async () => (body === undefined ? '' : JSON.stringify(body)),
        }
      },
    })
    const stored = () => built.memory.connections.get('alice:github')
    return {
      ...built,
      calls,
      replies,
      stored,
      later: (hours: number) => (clock = new Date(NOW.getTime() + hours * 3_600_000)),
      connect: async (repositories: string[] = []) => {
        await built.service.start('alice', { provider: 'github', origin: ORIGIN })
        const status = await built.service.complete('alice', {
          provider: 'github',
          code: 'c1',
          state: 'state-abc',
        })
        if (repositories.length) await built.service.saveGitHubRepositories('alice', repositories)
        return status
      },
    }
  }

  it('conecta com PKCE e guarda os tokens só cifrados', async () => {
    const { service, connect, calls, stored } = setup()
    const { url } = await service.start('alice', { provider: 'github', origin: ORIGIN })
    const query = new URL(url).searchParams
    expect(query.get('scope')).toBe('repo')
    expect(query.get('code_challenge_method')).toBe('S256')
    expect(query.get('redirect_uri')).toBe(`${ORIGIN}/integracoes/github/callback`)

    expect(await connect()).toMatchObject({ provider: 'github', account: 'ana', scopes: ['repo'] })
    const verifier = new URLSearchParams(calls[0]!.body).get('code_verifier')!
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(
      query.get('code_challenge'),
    )
    expect(JSON.stringify(stored())).not.toMatch(/gh-1|rt-1/)
  })

  it('sem a permissão, ou sem ler a conta, não grava nada e devolve o acesso', async () => {
    for (const first of [
      { [AUTH]: { body: { access_token: 'gh-1', scope: '' } } },
      { [`${API}/user`]: { status: 500 } },
    ]) {
      const { connect, calls, stored } = setup(first)
      await expect(connect()).rejects.toBeInstanceOf(IntegrationError)
      expect(calls.at(-1)).toMatchObject({ method: 'DELETE' })
      expect(stored()).toBeUndefined()
    }
  })

  it('sem chave de cifra válida, nem começa', async () => {
    const { service } = build({
      config: () => ({ ...CONFIG, github: { ...CONFIG.github, credentialKey: 'curta' } }),
    })
    await expect(
      service.start('alice', { provider: 'github', origin: ORIGIN }),
    ).rejects.toMatchObject({ code: 'integration.not_configured' })
  })

  it('separa issues de PRs, junta os repositórios e só faz GET na API de dados', async () => {
    const { service, connect, calls } = setup({
      [`${API}/repos/ana/app/`]: {
        body: [item(3, { pull_request: { url: 'x' }, draft: true }), item(1), { lixo: true }],
      },
      [`${API}/repos/ana/site/`]: { body: [item(2, { user: null })] },
    })
    await connect(['ana/app', 'ana/site'])
    const before = calls.length
    await service.githubRepositories('alice')
    const overview = await service.githubOverview('alice')
    expect(
      overview.items.map(({ kind, repository, number, draft, author }) => ({
        kind,
        repository,
        number,
        draft,
        author,
      })),
    ).toEqual([
      { kind: 'pull', repository: 'ana/app', number: 3, draft: true, author: 'ana' },
      { kind: 'issue', repository: 'ana/site', number: 2, draft: false, author: null },
      { kind: 'issue', repository: 'ana/app', number: 1, draft: false, author: 'ana' },
    ])
    expect(calls.length).toBeGreaterThan(before)
    expect(calls.slice(before).every(({ method }) => method === 'GET')).toBe(true)
  })

  it('sem conexão ou sem repositório escolhido, não chama o GitHub', async () => {
    const { service, connect, calls } = setup()
    expect(await service.githubOverview('alice')).toMatchObject({ connected: false })
    await connect()
    const before = calls.length
    expect(await service.githubOverview('alice')).toMatchObject({ connected: true, items: [] })
    expect(calls).toHaveLength(before)
  })

  it('segue as páginas até o limite e avisa quando sobra', async () => {
    const page = Array.from({ length: 100 }, () => item(1))
    const { service, connect, calls } = setup({ [`${API}/repos/ana/app/`]: { body: page } })
    await connect(['ana/app'])
    const overview = await service.githubOverview('alice')
    expect(overview.items).toHaveLength(300)
    expect(overview.partial).toEqual(['ana/app'])
    expect(calls.at(-1)!.url).toContain('page=3')
  })

  it('repositório negado não derruba os outros; limite de uso, sim', async () => {
    const { service, connect, replies } = setup({
      [`${API}/repos/ana/app/`]: { body: [item(1)] },
      [`${API}/repos/org/fechado/`]: { status: 403, headers: { 'x-ratelimit-remaining': '41' } },
    })
    await connect(['ana/app', 'org/fechado'])
    expect(await service.githubOverview('alice')).toMatchObject({
      items: [{ number: 1 }],
      denied: ['org/fechado'],
    })
    replies[`${API}/repos/org/fechado/`] = {
      status: 403,
      headers: { 'x-ratelimit-remaining': '0' },
    }
    await expect(service.githubOverview('alice')).rejects.toMatchObject({
      code: 'integration.rate_limited',
    })
  })

  it('renova o token vencido uma vez só, mesmo com duas telas, e guarda o novo', async () => {
    const { service, connect, calls, replies, later } = setup({
      [`${API}/repos/ana/app/`]: { body: [item(1)] },
    })
    await connect(['ana/app'])
    replies[AUTH] = { body: { access_token: 'gh-2', refresh_token: 'rt-2', expires_in: 28800 } }
    later(9)
    calls.length = 0
    await Promise.all([service.githubOverview('alice'), service.githubOverview('alice')])
    const renewals = () => calls.filter(({ url }) => url === AUTH)
    expect(renewals()).toHaveLength(1)
    expect(calls.at(-1)!.headers['Authorization']).toBe('Bearer gh-2')
    later(18)
    await service.githubOverview('alice')
    expect(new URLSearchParams(renewals().at(-1)!.body).get('refresh_token')).toBe('rt-2')
  })

  it('renovação recusada, que vem com 200, pede nova conexão; GitHub fora do ar, não', async () => {
    const { service, connect, calls, replies, stored, later } = setup()
    await connect(['ana/app'])
    later(9)
    replies[AUTH] = { status: 503, body: {} }
    await expect(service.githubOverview('alice')).rejects.toMatchObject({
      code: 'integration.exchange_failed',
    })
    expect(stored()?.status).toMatchObject({ issue: null })
    replies[AUTH] = { body: { error: 'bad_refresh_token' } }
    await expect(service.githubOverview('alice')).rejects.toMatchObject({
      code: 'integration.reauth',
    })
    expect(stored()?.status).toMatchObject({ issue: 'reauth' })
    const before = calls.length
    await expect(service.githubOverview('alice')).rejects.toMatchObject({
      code: 'integration.reauth',
    })
    expect(calls).toHaveLength(before)
  })

  it('token sem renovação não expira', async () => {
    const { service, connect, calls, later } = setup({
      [AUTH]: { body: { access_token: 'gh-1', scope: 'repo' } },
      [`${API}/repos/ana/app/`]: { body: [] },
    })
    await connect(['ana/app'])
    later(24 * 30)
    await service.githubOverview('alice')
    expect(calls.filter(({ url }) => url === AUTH)).toHaveLength(1)
  })

  it('reconectar a mesma conta mantém a escolha; outra conta começa do zero', async () => {
    const { service, connect, replies } = setup({ [`${API}/repos/`]: { body: [] } })
    await connect(['ana/app'])
    await connect()
    expect((await service.githubOverview('alice')).repositories).toEqual(['ana/app'])
    replies[`${API}/user`] = { body: { login: 'bia' } }
    await connect()
    expect((await service.githubOverview('alice')).repositories).toEqual([])
  })

  it('desconectar renova o token vencido para revogar, e apaga tudo mesmo se falhar', async () => {
    for (const status of [204, 500]) {
      const { service, connect, calls, replies, stored, later } = setup({
        [`${API}/applications/gh-client/grant`]: { status },
      })
      await connect(['ana/app'])
      replies[AUTH] = { body: { access_token: 'gh-2', refresh_token: 'rt-2', expires_in: 28800 } }
      later(9)
      await service.disconnect('alice', { provider: 'github' })
      expect(calls.at(-1)).toMatchObject({
        method: 'DELETE',
        body: JSON.stringify({ access_token: 'gh-2' }),
      })
      expect(stored()).toBeUndefined()
    }
  })
})

describe('Gmail: leitura na hora e rascunhos, sem envio (ADR-147)', () => {
  const TOKEN = 'https://oauth2.googleapis.com/token'
  const REVOKE = 'https://oauth2.googleapis.com/revoke'
  const API = 'https://gmail.googleapis.com/gmail/v1/users/me'
  const BOTH = `${GMAIL_READ_SCOPE} ${GMAIL_DRAFT_SCOPE}`
  const INBOX = { query: '', pageToken: null }
  const DRAFT = { to: ['bia@example.com'], subject: 'Oi', body: 'Olá' }
  type Routes = Parameters<typeof fakeFetch>[0]

  const json = (body: unknown) => ({ body: JSON.stringify(body) })
  const token = (extra: object = {}) =>
    json({ access_token: 'gm-1', refresh_token: 'gr-1', expires_in: 3600, scope: BOTH, ...extra })
  const message = (id: string) =>
    json({
      id,
      labelIds: ['INBOX', 'UNREAD'],
      snippet: 'Come&ccedil;o',
      internalDate: '1797757200000',
      payload: {
        mimeType: 'text/plain',
        headers: [
          { name: 'From', value: 'Bia <bia@example.com>' },
          { name: 'Subject', value: `Assunto ${id}` },
        ],
        body: { data: Buffer.from('Olá').toString('base64url') },
      },
    })

  function setup(routes: Routes = {}) {
    // A ordem importa: `fakeFetch` usa o primeiro prefixo que combina.
    const table: Routes = {
      ...routes,
      ...Object.fromEntries(
        Object.entries({
          [TOKEN]: token(),
          [REVOKE]: { body: '' },
          [`${API}/profile`]: json({ emailAddress: 'ana@example.com' }),
          [`${API}/messages?`]: json({ messages: [{ id: 'm1' }, { id: 'm2' }] }),
          [`${API}/messages/m1`]: message('m1'),
          [`${API}/messages/m2`]: message('m2'),
          [`${API}/drafts`]: json({ id: 'd1' }),
        }).filter(([url]) => !(url in routes)),
      ),
    }
    const clock = { now: NOW }
    const built = build({ routes: table, now: () => clock.now })
    const connect = async (provider: 'gmail' | 'google-calendar' = 'gmail') => {
      await built.service.start('alice', { provider, origin: ORIGIN, access: 'read' })
      return built.service.complete('alice', { provider, code: 'c', state: 'state-abc' })
    }
    const revoked = () => built.http.calls.filter((call) => call.url === REVOKE)
    const stored = () => built.memory.connections.get('alice:gmail')
    return { ...built, table, clock, connect, revoked, stored }
  }

  it('pede só leitura e rascunhos, e guarda os tokens cifrados', async () => {
    const { service, connect, stored } = setup()
    const { url } = await service.start('alice', {
      provider: 'gmail',
      origin: ORIGIN,
      access: 'read',
    })
    const query = new URL(url).searchParams
    expect(query.get('scope')).toBe(BOTH)
    expect(query.get('access_type')).toBe('offline')
    expect(query.get('redirect_uri')).toBe(`${ORIGIN}/integracoes/gmail/callback`)
    expect(await connect()).toMatchObject({ provider: 'gmail', account: 'ana@example.com' })
    expect(JSON.stringify(stored())).not.toMatch(/gm-1|gr-1/)
  })

  it('sem chave de cifra válida, nem começa', async () => {
    const { service } = build({
      config: () => ({ ...CONFIG, gmail: { ...CONFIG.gmail, credentialKey: 'curta' } }),
    })
    await expect(
      service.start('alice', { provider: 'gmail', origin: ORIGIN, access: 'read' }),
    ).rejects.toMatchObject({ code: 'integration.not_configured' })
  })

  it('leitura desmarcada, ou conta que não abre, não conecta e devolve o acesso', async () => {
    for (const routes of [
      { [TOKEN]: token({ scope: GMAIL_DRAFT_SCOPE }) },
      { [`${API}/profile`]: { status: 500, body: '' } },
    ]) {
      const { connect, stored, revoked } = setup(routes)
      await expect(connect()).rejects.toBeInstanceOf(IntegrationError)
      expect(stored()).toBeUndefined()
      expect(revoked()).toHaveLength(1)
    }
  })

  it('rascunho desmarcado: lê, mas não oferece nem cria rascunho', async () => {
    const { service, connect, http } = setup({ [TOKEN]: token({ scope: GMAIL_READ_SCOPE }) })
    await connect()
    expect(await service.gmailMessages('alice', INBOX)).toMatchObject({ canDraft: false })
    await expect(service.createGmailDraft('alice', DRAFT)).rejects.toMatchObject({
      code: 'integration.scope_missing',
    })
    expect(http.calls.some((call) => call.url.includes('/drafts'))).toBe(false)
  })

  it('no Gmail, só faz leituras e cria rascunho; nenhum endereço de envio é chamado', async () => {
    const { service, connect, http } = setup()
    await connect()
    const list = await service.gmailMessages('alice', INBOX)
    expect(list.messages.map(({ id, unread }) => [id, unread])).toEqual([
      ['m1', true],
      ['m2', true],
    ])
    expect(await service.gmailMessage('alice', 'm1')).toMatchObject({
      subject: 'Assunto m1',
      content: [{ kind: 'text', value: 'Olá' }],
    })
    await service.createGmailDraft('alice', DRAFT)
    const calls = http.calls.filter((call) => call.url.startsWith(API))
    expect(calls.filter((call) => call.init.method !== 'GET').map((call) => call.url)).toEqual([
      `${API}/drafts`,
    ])
    expect(calls.some((call) => /\/send\b/.test(call.url))).toBe(false)
  })

  it('mensagem apagada some da lista e, aberta, volta nula', async () => {
    const { service, connect } = setup({ [`${API}/messages/m1`]: { status: 404, body: '' } })
    await connect()
    const list = await service.gmailMessages('alice', INBOX)
    expect(list.messages.map(({ id }) => id)).toEqual(['m2'])
    expect(await service.gmailMessage('alice', 'm1')).toBeNull()
  })

  it('sem conexão, a lista vem vazia sem chamar o Gmail', async () => {
    const { service, http } = setup()
    expect(await service.gmailMessages('alice', INBOX)).toMatchObject({ connected: false })
    await expect(service.gmailMessage('alice', 'm1')).rejects.toMatchObject({
      code: 'integration.not_connected',
    })
    expect(http.calls).toEqual([])
  })

  it('renova o token vencido e o guarda cifrado; acesso revogado pede nova conexão', async () => {
    const { service, connect, table, clock, stored, http } = setup()
    await connect()
    clock.now = new Date(NOW.getTime() + 2 * 3_600_000)
    table[TOKEN] = json({ access_token: 'gm-2', expires_in: 3600 })
    await service.gmailMessages('alice', INBOX)
    await service.gmailMessages('alice', INBOX)
    expect(http.calls.filter((call) => call.url === TOKEN)).toHaveLength(2)
    expect(http.calls.at(-1)!.init.headers['Authorization']).toBe('Bearer gm-2')
    expect(JSON.stringify(stored())).not.toContain('gm-2')

    clock.now = new Date(NOW.getTime() + 4 * 3_600_000)
    table[TOKEN] = { status: 400, body: '{"error":"invalid_grant"}' }
    await expect(service.gmailMessages('alice', INBOX)).rejects.toMatchObject({
      code: 'integration.reauth',
      message: expect.stringContaining('Gmail'),
    })
    expect(stored()?.status).toMatchObject({ issue: 'reauth' })
  })

  it('limite de uso vira aviso de esperar', async () => {
    const { service, connect, table } = setup()
    await connect()
    table[`${API}/messages?`] = { status: 403, body: '{"reason":"userRateLimitExceeded"}' }
    await expect(service.gmailMessages('alice', INBOX)).rejects.toMatchObject({
      code: 'integration.rate_limited',
    })
  })

  it('revogar derruba o projeto inteiro no Google: só acontece quando sai a última conexão', async () => {
    for (const [first, last] of [
      ['gmail', 'google-calendar'],
      ['google-calendar', 'gmail'],
    ] as const) {
      const { service, connect, revoked, memory } = setup({
        [TOKEN]: token({ scope: `${BOTH} ${GOOGLE_CALENDAR_SCOPE}` }),
      })
      await connect('gmail')
      await connect('google-calendar')
      await service.disconnect('alice', { provider: first })
      expect(revoked()).toHaveLength(0)
      expect([...memory.connections.keys()]).toEqual([`alice:${last}`])
      await service.disconnect('alice', { provider: last })
      expect(revoked()[0]?.init.body).toBe('token=gr-1')
      expect(memory.connections.size).toBe(0)
    }
  })

  it('reconexão com a leitura desmarcada não derruba o que já estava conectado', async () => {
    const { connect, table, revoked, stored } = setup()
    await connect()
    table[TOKEN] = token({ scope: GMAIL_DRAFT_SCOPE })
    await expect(connect()).rejects.toMatchObject({ code: 'integration.scope_missing' })
    expect(revoked()).toHaveLength(0)
    expect(stored()).toBeDefined()
  })
})
