import {
  integrationCallbackPath,
  type CompleteIntegrationInput,
  type ConnectListenBrainzInput,
  type IntegrationProvider,
  type IntegrationStatus,
  type ListenBrainzRecent,
  type ListenBrainzRecentInput,
  type StartIntegrationInput,
} from '@lifeos/contracts'
import {
  discogsAccessTokenRequest,
  discogsAuthorizeUrl,
  discogsRequestTokenRequest,
  lastfmAuthorizeUrl,
  lastfmSessionRequest,
  parseFormBody,
  spotifyAuthorizeUrl,
  spotifyTokenRequest,
  type HttpRequest,
  type OAuthNonce,
} from './providers'
import { hasListensPayload, listensHeaders, listensUrl, parseListens } from './listenbrainz'

/**
 * Conexões OAuth (ADR-047). Regras de negócio: origem da lista permitida, estado vinculado ao
 * usuário que iniciou, validade de 10 minutos e uso único. Não há efeitos fora das portas recebidas.
 */

export type IntegrationErrorCode =
  | 'integration.not_configured'
  | 'integration.invalid_origin'
  | 'integration.invalid_state'
  | 'integration.expired'
  | 'integration.exchange_failed'
  | 'integration.user_not_found'

/** Mensagens em PT-BR seguras para exibir. Nunca incluem tokens, códigos ou respostas do provedor. */
const MESSAGES: Record<IntegrationErrorCode, string> = {
  'integration.not_configured': 'Esta integração ainda não está configurada.',
  'integration.invalid_origin': 'Endereço de retorno não permitido.',
  'integration.invalid_state':
    'Este retorno não corresponde a uma conexão iniciada. Tente de novo.',
  'integration.expired': 'A conexão expirou. Comece de novo.',
  'integration.exchange_failed': 'O serviço não confirmou a conexão. Tente de novo.',
  'integration.user_not_found':
    'Usuário não encontrado no ListenBrainz. Confira o nome em listenbrainz.org.',
}

export class IntegrationError extends Error {
  readonly code: IntegrationErrorCode

  constructor(code: IntegrationErrorCode) {
    super(MESSAGES[code])
    this.name = 'IntegrationError'
    this.code = code
  }
}

export interface IntegrationConfig {
  spotify: { clientId: string; clientSecret: string }
  lastfm: { apiKey: string; sharedSecret: string }
  discogs: { consumerKey: string; consumerSecret: string }
}

/** Autorização iniciada e ainda não concluída. Guarda só o necessário para a troca. */
export interface PendingAuth {
  uid: string
  provider: IntegrationProvider
  data: Record<string, string>
  expiresAt: string
}

export interface IntegrationStore {
  savePending(id: string, pending: PendingAuth): Promise<void>
  /** Lê e apaga em uma operação: a mesma autorização não serve duas vezes. */
  takePending(id: string): Promise<PendingAuth | null>
  saveConnection(
    uid: string,
    status: IntegrationStatus,
    secret: Record<string, string>,
  ): Promise<void>
  /** Status público de uma conexão, ou nulo. Não lê segredos. */
  getConnection(uid: string, provider: string): Promise<IntegrationStatus | null>
}

export interface HttpResponseLike {
  ok: boolean
  /** Código HTTP, quando o cliente de rede informa. Usado para distinguir usuário inexistente. */
  status?: number
  text(): Promise<string>
}

export type FetchLike = (
  url: string,
  init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string },
) => Promise<HttpResponseLike>

export interface IntegrationDeps {
  store: IntegrationStore
  fetch: FetchLike
  now: () => Date
  /** Identificador aleatório e não adivinhável (base64url). */
  randomId: () => string
  nonce: () => OAuthNonce
  allowedOrigins: readonly string[]
  config: () => IntegrationConfig
}

const PENDING_MINUTES = 10
const SPOTIFY_SCOPE = 'user-read-recently-played'

export interface StartResult {
  url: string
}

export function createIntegrationService(deps: IntegrationDeps) {
  async function send(request: HttpRequest): Promise<string> {
    const response = await deps.fetch(request.url, {
      method: request.method,
      headers: request.headers,
      ...(request.body === undefined ? {} : { body: request.body }),
    })
    if (!response.ok) throw new IntegrationError('integration.exchange_failed')
    return response.text()
  }

  async function sendJson(request: HttpRequest): Promise<Record<string, unknown>> {
    const text = await send(request)
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>
    } catch {
      // Resposta fora do formato: tratada como falha de troca abaixo.
    }
    throw new IntegrationError('integration.exchange_failed')
  }

  function expiry(now: Date): string {
    return new Date(now.getTime() + PENDING_MINUTES * 60_000).toISOString()
  }

  /** Confere que a autorização existe, é do mesmo usuário e do mesmo provedor, e ainda vale. */
  async function takeValid(
    id: string,
    uid: string,
    provider: IntegrationProvider,
    now: Date,
  ): Promise<PendingAuth> {
    const pending = await deps.store.takePending(id)
    if (!pending || pending.uid !== uid || pending.provider !== provider) {
      throw new IntegrationError('integration.invalid_state')
    }
    if (Date.parse(pending.expiresAt) <= now.getTime()) {
      throw new IntegrationError('integration.expired')
    }
    return pending
  }

  function requireSet(values: string[]): void {
    if (values.some((value) => value.trim() === '')) {
      throw new IntegrationError('integration.not_configured')
    }
  }

  /** Lê as escutas recentes. Erro de rede ou resposta fora do formato vira falha de troca. */
  async function fetchListens(username: string, count: number, before?: number): Promise<unknown> {
    const response = await deps.fetch(listensUrl(username, count, before), {
      method: 'GET',
      headers: listensHeaders(),
    })
    if (response.status === 404) throw new IntegrationError('integration.user_not_found')
    if (!response.ok) throw new IntegrationError('integration.exchange_failed')
    try {
      return JSON.parse(await response.text()) as unknown
    } catch {
      throw new IntegrationError('integration.exchange_failed')
    }
  }

  /**
   * Conecta o ListenBrainz pelo nome de usuário. Confere que o usuário existe lendo uma escuta;
   * não há segredo a guardar, então o status é a única coisa salva.
   */
  async function connectListenBrainz(
    uid: string,
    input: ConnectListenBrainzInput,
  ): Promise<IntegrationStatus> {
    const body = await fetchListens(input.username, 1)
    if (!hasListensPayload(body)) throw new IntegrationError('integration.exchange_failed')
    const status: IntegrationStatus = {
      provider: 'listenbrainz',
      connected: true,
      connectedAt: deps.now().toISOString(),
      account: input.username,
    }
    await deps.store.saveConnection(uid, status, {})
    return status
  }

  /**
   * Escutas da conta conectada, uma página por vez (mais recentes, ou anteriores a `before`). Sem
   * conexão, devolve lista vazia sem chamar o serviço.
   */
  async function listenBrainzRecent(
    uid: string,
    input: ListenBrainzRecentInput = {},
  ): Promise<ListenBrainzRecent> {
    const status = await deps.store.getConnection(uid, 'listenbrainz')
    if (!status || !status.account) return { username: null, listens: [] }
    const body = await fetchListens(status.account, input.count ?? 10, input.before)
    if (!hasListensPayload(body)) throw new IntegrationError('integration.exchange_failed')
    return { username: status.account, listens: parseListens(body) }
  }

  async function start(uid: string, input: StartIntegrationInput): Promise<StartResult> {
    const origin = new URL(input.origin).origin
    if (!deps.allowedOrigins.includes(origin)) {
      throw new IntegrationError('integration.invalid_origin')
    }
    const config = deps.config()
    const callback = `${origin}${integrationCallbackPath(input.provider)}`
    const now = deps.now()

    if (input.provider === 'spotify') {
      requireSet([config.spotify.clientId, config.spotify.clientSecret])
      const state = deps.randomId()
      await deps.store.savePending(`spotify_${state}`, {
        uid,
        provider: 'spotify',
        data: { redirectUri: callback },
        expiresAt: expiry(now),
      })
      return {
        url: spotifyAuthorizeUrl({
          clientId: config.spotify.clientId,
          redirectUri: callback,
          state,
          scope: SPOTIFY_SCOPE,
        }),
      }
    }

    if (input.provider === 'lastfm') {
      requireSet([config.lastfm.apiKey, config.lastfm.sharedSecret])
      return { url: lastfmAuthorizeUrl({ apiKey: config.lastfm.apiKey, callback }) }
    }

    requireSet([config.discogs.consumerKey, config.discogs.consumerSecret])
    const text = await send(
      discogsRequestTokenRequest({
        consumerKey: config.discogs.consumerKey,
        consumerSecret: config.discogs.consumerSecret,
        callback,
        nonce: deps.nonce(),
      }),
    )
    const fields = parseFormBody(text)
    const token = fields['oauth_token']
    const tokenSecret = fields['oauth_token_secret']
    if (!token || !tokenSecret) throw new IntegrationError('integration.exchange_failed')
    await deps.store.savePending(`discogs_${token}`, {
      uid,
      provider: 'discogs',
      data: { tokenSecret },
      expiresAt: expiry(now),
    })
    return { url: discogsAuthorizeUrl(token) }
  }

  async function complete(
    uid: string,
    input: CompleteIntegrationInput,
  ): Promise<IntegrationStatus> {
    const now = deps.now()
    const config = deps.config()
    const connectedAt = now.toISOString()

    if (input.provider === 'spotify') {
      const pending = await takeValid(`spotify_${input.state}`, uid, 'spotify', now)
      requireSet([config.spotify.clientId, config.spotify.clientSecret])
      const body = await sendJson(
        spotifyTokenRequest({
          code: input.code,
          redirectUri: pending.data['redirectUri'] ?? '',
          clientId: config.spotify.clientId,
          clientSecret: config.spotify.clientSecret,
        }),
      )
      const accessToken = stringField(body, 'access_token')
      if (!accessToken) throw new IntegrationError('integration.exchange_failed')
      // Valor ausente ou inválido vira uma hora, para a data de expiração nunca ser inválida.
      const parsedExpiry = Number(body['expires_in'])
      const expiresIn = Number.isFinite(parsedExpiry) && parsedExpiry > 0 ? parsedExpiry : 3600
      return save(uid, 'spotify', null, connectedAt, {
        accessToken,
        refreshToken: stringField(body, 'refresh_token') ?? '',
        expiresAt: new Date(now.getTime() + expiresIn * 1000).toISOString(),
      })
    }

    if (input.provider === 'lastfm') {
      requireSet([config.lastfm.apiKey, config.lastfm.sharedSecret])
      const body = await sendJson(
        lastfmSessionRequest({
          apiKey: config.lastfm.apiKey,
          sharedSecret: config.lastfm.sharedSecret,
          token: input.token,
        }),
      )
      const session = objectField(body, 'session')
      const key = session ? stringField(session, 'key') : undefined
      if (!session || !key) throw new IntegrationError('integration.exchange_failed')
      const account = stringField(session, 'name') ?? null
      return save(uid, 'lastfm', account, connectedAt, { sessionKey: key })
    }

    const pending = await takeValid(`discogs_${input.oauthToken}`, uid, 'discogs', now)
    requireSet([config.discogs.consumerKey, config.discogs.consumerSecret])
    const text = await send(
      discogsAccessTokenRequest({
        consumerKey: config.discogs.consumerKey,
        consumerSecret: config.discogs.consumerSecret,
        token: input.oauthToken,
        tokenSecret: pending.data['tokenSecret'] ?? '',
        verifier: input.oauthVerifier,
        nonce: deps.nonce(),
      }),
    )
    const fields = parseFormBody(text)
    const accessToken = fields['oauth_token']
    const accessSecret = fields['oauth_token_secret']
    if (!accessToken || !accessSecret) throw new IntegrationError('integration.exchange_failed')
    return save(uid, 'discogs', null, connectedAt, { accessToken, accessSecret })
  }

  async function save(
    uid: string,
    provider: IntegrationProvider,
    account: string | null,
    connectedAt: string,
    secret: Record<string, string>,
  ): Promise<IntegrationStatus> {
    const status: IntegrationStatus = { provider, connected: true, connectedAt, account }
    await deps.store.saveConnection(uid, status, secret)
    return status
  }

  return { start, complete, connectListenBrainz, listenBrainzRecent }
}

function objectField(
  source: Record<string, unknown>,
  key: string,
): Record<string, unknown> | undefined {
  const value = source[key]
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined
}

function stringField(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}
