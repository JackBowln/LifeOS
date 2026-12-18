import { describe, expect, it } from 'vitest'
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
  lastfm: { apiKey: 'lf-key', sharedSecret: 'lf-shared' },
  discogs: { consumerKey: 'dc-key', consumerSecret: 'dc-secret' },
}

function memoryStore() {
  const pending = new Map<string, PendingAuth>()
  const connections = new Map<string, { status: unknown; secret: Record<string, string> }>()
  return {
    pending,
    connections,
    store: {
      async savePending(id: string, value: PendingAuth) {
        pending.set(id, value)
      },
      async takePending(id: string) {
        const value = pending.get(id) ?? null
        pending.delete(id)
        return value
      },
      async saveConnection(uid: string, status: unknown, secret: Record<string, string>) {
        connections.set(`${uid}:${(status as { provider: string }).provider}`, { status, secret })
      },
      async getConnection(uid: string, provider: string) {
        const found = connections.get(`${uid}:${provider}`)
        return found ? (found.status as never) : null
      },
    },
  }
}

interface Call {
  url: string
  init: { method: string; headers: Record<string, string>; body?: string }
}

/** Respostas por prefixo de URL. Sem rede: cada chamada fica registrada para conferência. */
function fakeFetch(routes: Record<string, { ok?: boolean; status?: number; body: string }>) {
  const calls: Call[] = []
  const fetch = async (url: string, init: Call['init']) => {
    calls.push({ url, init })
    const key = Object.keys(routes).find((prefix) => url.startsWith(prefix))
    if (!key) throw new Error(`rota inesperada: ${url}`)
    const route = routes[key]!
    const status = route.status ?? (route.ok === false ? 500 : 200)
    return { ok: route.ok ?? true, status, text: async () => route.body }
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

  it('Last.fm: aponta para a autorização com a chave e a rota de retorno', async () => {
    const { service } = build()
    const { url } = await service.start('alice', { provider: 'lastfm', origin: ORIGIN })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('api_key')).toBe('lf-key')
    expect(parsed.searchParams.get('cb')).toBe(`${ORIGIN}/integracoes/lastfm/callback`)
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

  it('recusa retorno de outro usuário e consome a autorização mesmo assim', async () => {
    const { service, memory } = build({
      routes: { 'https://accounts.spotify.com/api/token': { body: '{}' } },
    })
    await service.start('alice', { provider: 'spotify', origin: ORIGIN })
    await expect(
      service.complete('bob', { provider: 'spotify', code: 'c', state: 'state-abc' }),
    ).rejects.toMatchObject({ code: 'integration.invalid_state' })
    expect(memory.pending.has('spotify_state-abc')).toBe(false)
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

  it('Last.fm: assina a troca de sessão e guarda a chave e o nome da conta', async () => {
    const { service, memory, http } = build({
      routes: {
        'https://ws.audioscrobbler.com/2.0/': {
          body: JSON.stringify({ session: { name: 'usuario', key: 'SK-1' } }),
        },
      },
    })
    const status = await service.complete('alice', {
      provider: 'lastfm',
      token: 'lf-token',
    })
    expect(status.account).toBe('usuario')
    expect(memory.connections.get('alice:lastfm')?.secret).toEqual({ sessionKey: 'SK-1' })
    const body = new URLSearchParams(http.calls[0]!.init.body)
    expect(body.get('method')).toBe('auth.getSession')
    expect(body.get('token')).toBe('lf-token')
    expect(body.get('api_sig')).toMatch(/^[0-9a-f]{32}$/)
    expect(body.get('format')).toBe('json')
  })

  it('Last.fm: resposta sem sessão vira falha de troca', async () => {
    const { service } = build({
      routes: { 'https://ws.audioscrobbler.com/2.0/': { body: '{"error":4}' } },
    })
    await expect(
      service.complete('alice', { provider: 'lastfm', token: 't' }),
    ).rejects.toMatchObject({ code: 'integration.exchange_failed' })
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
        { listenedAt: 1_700_000_000, artist: 'Radiohead', track: 'Creep', release: 'Pablo Honey' },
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
