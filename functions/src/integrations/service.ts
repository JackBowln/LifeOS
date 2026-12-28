import {
  DISCOGS_RESULTS_MAX,
  GITHUB_SCOPE,
  GMAIL_DRAFT_SCOPE,
  GMAIL_READ_SCOPE,
  GOOGLE_CALENDAR_SCOPE,
  type CalendarEvent,
  type CalendarProvider,
  type ConnectICloudInput,
  integrationCallbackPath,
  SPOTIFY_CONTROL_SCOPE,
  SPOTIFY_READ_SCOPES,
  type SpotifyRecent,
  type SpotifyRecentInput,
  type CompleteIntegrationInput,
  type ConnectListenBrainzInput,
  type DisconnectIntegrationInput,
  type DiscogsSearch,
  type GitHubItem,
  type GitHubOverview,
  type GitHubRepositories,
  type GmailDraftInput,
  type GmailMessage,
  type GmailMessages,
  type GmailMessagesInput,
  type IntegrationFailure,
  type IntegrationProvider,
  type IntegrationStatus,
  type ListenBrainzRecent,
  type ListenBrainzRecentInput,
  type SpotifyControlInput,
  type SpotifyPlayback,
  type StartIntegrationInput,
} from '@lifeos/contracts'
import {
  discogsAccessTokenRequest,
  discogsAuthorizeUrl,
  discogsRequestTokenRequest,
  discogsSearchRequest,
  parseFormBody,
  spotifyAuthorizeUrl,
  spotifyTokenRequest,
  type HttpRequest,
  type OAuthNonce,
} from './providers'
import { parseDiscogsSearch } from './discogs'
import {
  GITHUB_PAGE_SIZE,
  githubAuthorizeUrl,
  githubItemsPath,
  githubRead,
  githubRefreshRequest,
  githubRepositoriesPath,
  githubRevokeRequest,
  githubTokenRequest,
  isGitHubRateLimit,
  parseGitHubAccount,
  parseGitHubItems,
  parseGitHubRepositories,
} from './github'
import {
  gmailDraftRequest,
  gmailListPath,
  gmailMessagePath,
  gmailRead,
  gmailSummaryPath,
  parseGmailAccount,
  parseGmailList,
  parseGmailMessage,
  parseGmailSummary,
} from './gmail'
import {
  googleAuthorizeUrl,
  googleEventsUrl,
  googleRefreshRequest,
  googleRevokeRequest,
  googleTokenRequest,
  isGoogleRateLimit,
  needsFullSync,
  parseGooglePage,
} from './google-calendar'
import {
  calendarsFingerprint,
  calendarsRequest,
  eventsRequest,
  homeRequest,
  parseCalendarData,
  parseCalendars,
  parseHome,
  parseICloudEvents,
  parsePrincipal,
  principalRequest,
  type DavRequest,
} from './icloud'
import { DAY_MS, syncWindowAt } from './calendar-event'
import { hasListensPayload, listensHeaders, listensUrl, parseListens } from './listenbrainz'
import {
  disconnectedPlayback,
  parseCurrentlyPlaying,
  parseArtistImage,
  parseRecent,
  parseRecentList,
  playbackState,
  SPOTIFY_COMMANDS,
  spotifyCurrentlyPlayingUrl,
  spotifyArtistUrl,
  spotifyRecentUrl,
  spotifyRefreshRequest,
  type CurrentSnapshot,
  type RecentSnapshot,
} from './spotify'

/**
 * Conexões OAuth (ADR-047) e Spotify (seção 3). Regras de negócio: origem da lista permitida, estado
 * vinculado ao usuário que iniciou, validade de 10 minutos e uso único. Não há efeitos fora das
 * portas recebidas.
 */

export type IntegrationErrorCode =
  | 'integration.not_configured'
  | 'integration.invalid_origin'
  | 'integration.invalid_state'
  | 'integration.expired'
  | 'integration.exchange_failed'
  | 'integration.user_not_found'
  | 'integration.not_connected'
  | 'integration.scope_missing'
  | 'integration.invalid_credentials'
  | 'integration.reauth'
  | 'integration.rate_limited'
  | 'integration.no_device'
  | 'integration.premium_required'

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
  'integration.not_connected': 'Conecte o Spotify antes de usar esta função.',
  'integration.scope_missing': 'Falta uma permissão no Spotify. Conecte de novo para liberá-la.',
  'integration.invalid_credentials':
    'A Apple recusou o e-mail ou a senha de app. Confira os dois, ou crie outra senha de app.',
  'integration.reauth': 'A conexão com o Spotify expirou ou foi recusada. Conecte de novo.',
  'integration.rate_limited': 'Muitas consultas ao Spotify agora. Tente em alguns minutos.',
  'integration.no_device':
    'Nenhum dispositivo ativo no Spotify. Abra o Spotify em um aparelho e tente de novo.',
  'integration.premium_required': 'O controle de reprodução exige Spotify Premium na conta.',
}

export class IntegrationError extends Error {
  readonly code: IntegrationErrorCode

  constructor(code: IntegrationErrorCode, message = MESSAGES[code]) {
    super(message)
    this.name = 'IntegrationError'
    this.code = code
  }
}

export interface IntegrationConfig {
  spotify: { clientId: string; clientSecret: string }
  discogs: { consumerKey: string; consumerSecret: string }
  google: { clientId: string; clientSecret: string }
  /** Chave que cifra as senhas de app do iCloud. */
  icloud: { credentialKey: string }
  /** A chave cifra os tokens, que também permitem escrever nos repositórios. */
  github: { clientId: string; clientSecret: string; credentialKey: string }
  /** A chave cifra os tokens, que leem todo o Gmail e permitiriam enviar. */
  gmail: { clientId: string; clientSecret: string; credentialKey: string }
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
  /**
   * Lê e apaga em uma operação, só quando a autorização é do mesmo usuário e provedor. Autorização
   * de outro usuário fica intacta, para o dono ainda poder concluir. Uma vez usada, não serve de novo.
   */
  takePending(id: string, uid: string, provider: IntegrationProvider): Promise<PendingAuth | null>
  /** Grava status público e segredos. */
  saveConnection(
    uid: string,
    status: IntegrationStatus,
    secret: Record<string, string>,
  ): Promise<void>
  /**
   * Atualiza a conexão só se ela ainda for a mesma (`connectedAt` igual). Resposta atrasada não
   * recria uma conexão desfeita nem altera a conta que entrou no lugar.
   */
  updateConnection(
    uid: string,
    current: Pick<IntegrationStatus, 'provider' | 'connectedAt'>,
    patch: Partial<IntegrationStatus>,
    secret?: Record<string, string>,
  ): Promise<void>
  /** Status público de uma conexão, ou nulo. Não lê segredos. */
  getConnection(uid: string, provider: string): Promise<IntegrationStatus | null>
  /** Segredos de uma conexão (tokens), ou nulo. Só o backend lê. */
  getSecret(uid: string, provider: string): Promise<Record<string, string> | null>
  /** Instante ISO até quando o serviço pediu para não ser chamado, ou nulo. Vale para todas as contas. */
  getPause(provider: string): Promise<string | null>
  /** Grava a pausa. Nunca encurta uma pausa já gravada. */
  savePause(provider: string, until: string): Promise<void>
  /** Remove status e segredos. */
  deleteConnection(uid: string, provider: string): Promise<void>
  /**
   * Grava eventos copiados e apaga os removidos, só enquanto a conexão for a mesma. Com `replace`,
   * apaga também todo evento que não veio na lista.
   */
  writeEvents(
    uid: string,
    current: { provider: CalendarProvider; connectedAt: string },
    change: { events: CalendarEvent[]; removed: string[]; replace: boolean },
  ): Promise<void>
  /** Apaga todos os eventos copiados daquele calendário. */
  clearEvents(uid: string, provider: CalendarProvider): Promise<void>
}

export interface HttpResponseLike {
  ok: boolean
  /** Código HTTP, quando o cliente de rede informa. Usado para distinguir usuário inexistente. */
  status?: number
  headers?: { get(name: string): string | null }
  text(): Promise<string>
}

export type FetchLike = (
  url: string,
  init: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | DavRequest['method']
    headers: Record<string, string>
    body?: string
    redirect?: 'manual'
  },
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
  /** Cifra das credenciais com acesso amplo demais para ficarem legíveis no banco (ADR-143, 146 e 147). */
  cipher: {
    isKey: (key: string) => boolean
    seal: (text: string, key: string, context: string) => string
    open: (sealed: string, key: string, context: string) => string | null
  }
}

const PENDING_MINUTES = 10
/** Renova o token do Spotify quando faltar menos que isto para expirar. */
const REFRESH_MARGIN_MS = 60_000

/** Intervalo mínimo entre gravações iguais do estado: a tela consulta o Spotify a cada 30 segundos. */
const HEALTH_INTERVAL_MS = 5 * 60_000

/** Por quanto tempo uma leitura do Spotify serve para as outras abas e telas da mesma conta. */
const SPOTIFY_CACHE_MS = 15_000
/** Pausa quando o Spotify responde 429 sem dizer o prazo: a janela de contagem dele é de 30 s. */
const DEFAULT_PAUSE_SECONDS = 30

/** Erros que dizem respeito à conexão. Os demais (Premium, aparelho) são do comando pedido. */
const FAILURE_OF: Partial<Record<IntegrationErrorCode, IntegrationFailure>> = {
  'integration.exchange_failed': 'unavailable',
  'integration.rate_limited': 'rate_limited',
  'integration.user_not_found': 'user_not_found',
  'integration.reauth': 'reauth',
}

export interface StartResult {
  url: string
}

/** Escopos pedidos ao Spotify: os já concedidos, mais os de leitura e, se pedido, o de controle. */
function spotifyScopesFor(granted: readonly string[], access: 'read' | 'control'): string[] {
  const wanted: string[] = [...SPOTIFY_READ_SCOPES]
  if (access === 'control') wanted.push(SPOTIFY_CONTROL_SCOPE)
  return [...new Set([...granted, ...wanted])]
}

/** Escopos que o serviço confirmou; sem resposta clara, vale o que foi pedido. */
function scopesFrom(granted: unknown, fallback: readonly string[]): string[] {
  return typeof granted === 'string' && granted.trim() !== ''
    ? granted.trim().split(/\s+/)
    : [...fallback]
}

function spotifyFailure(status: number, command: boolean): IntegrationErrorCode {
  if (status === 401) return 'integration.reauth'
  if (status === 403) return command ? 'integration.premium_required' : 'integration.reauth'
  if (status === 404 && command) return 'integration.no_device'
  return 'integration.exchange_failed'
}

function pauseError(until: number, now: number): IntegrationError {
  const minutes = Math.max(1, Math.ceil((until - now) / 60_000))
  const wait = minutes < 90 ? `${minutes} min` : `${Math.ceil(minutes / 60)} h`
  return new IntegrationError(
    'integration.rate_limited',
    `O Spotify pediu uma pausa nas consultas. Tente de novo em cerca de ${wait}.`,
  )
}

export function createIntegrationService(deps: IntegrationDeps) {
  // ---------- Pausa pedida pelo Spotify (ADR-110) ----------

  /** O limite do Spotify é do aplicativo, não da conta: um 429 pausa as chamadas de todos. */
  let spotifyPausedUntil = 0

  function assertSpotifyOpen(): void {
    const now = deps.now().getTime()
    if (spotifyPausedUntil > now) throw pauseError(spotifyPausedUntil, now)
  }

  /** Antes de cada operação: inclui a pausa que outra instância da função tenha recebido. */
  async function checkSpotifyPause(): Promise<void> {
    assertSpotifyOpen()
    const stored = Date.parse((await deps.store.getPause('spotify')) ?? '')
    if (stored > spotifyPausedUntil) spotifyPausedUntil = stored
    assertSpotifyOpen()
  }

  /** Único caminho para o Spotify. Não chama durante a pausa e registra a que vier em um 429. */
  const spotifyFetch: FetchLike = async (url, init) => {
    assertSpotifyOpen()
    let response: HttpResponseLike
    try {
      response = await deps.fetch(url, init)
    } catch {
      throw new IntegrationError('integration.exchange_failed')
    }
    if (response.status !== 429) return response
    const informed = Number(response.headers?.get('Retry-After'))
    const seconds = informed > 0 && Number.isFinite(informed) ? informed : DEFAULT_PAUSE_SECONDS
    const now = deps.now().getTime()
    spotifyPausedUntil = Math.max(spotifyPausedUntil, now + Math.ceil(seconds) * 1000)
    try {
      await deps.store.savePause('spotify', new Date(spotifyPausedUntil).toISOString())
    } catch {
      // A pausa continua valendo nesta instância.
    }
    throw pauseError(spotifyPausedUntil, now)
  }

  async function send(request: HttpRequest, fetcher: FetchLike = deps.fetch): Promise<string> {
    const response = await fetcher(request.url, {
      method: request.method,
      headers: request.headers,
      ...(request.body === undefined ? {} : { body: request.body }),
    })
    if (!response.ok) throw new IntegrationError('integration.exchange_failed')
    return response.text()
  }

  async function sendJson(
    request: HttpRequest,
    fetcher?: FetchLike,
  ): Promise<Record<string, unknown>> {
    const text = await send(request, fetcher)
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
    const pending = await deps.store.takePending(id, uid, provider)
    if (!pending) throw new IntegrationError('integration.invalid_state')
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

  /**
   * Executa uma leitura e guarda o resultado no status, para a tela mostrar a última atualização e
   * o erro mesmo depois de recarregar.
   */
  async function tracked<T>(
    uid: string,
    status: IntegrationStatus,
    work: () => Promise<T>,
  ): Promise<T> {
    const now = deps.now()
    const at = now.toISOString()
    const recent = (instant: string | null | undefined) =>
      now.getTime() - Date.parse(instant ?? '') < HEALTH_INTERVAL_MS
    const record = async (patch: Partial<IntegrationStatus>) => {
      try {
        await deps.store.updateConnection(uid, status, patch)
      } catch {
        // O registro é informativo: não pode derrubar a leitura nem trocar o erro original.
      }
    }
    try {
      const result = await work()
      if (status.lastError || !recent(status.lastSuccessAt)) {
        await record({ lastSuccessAt: at, lastError: null })
      }
      return result
    } catch (error) {
      const code = error instanceof IntegrationError ? FAILURE_OF[error.code] : undefined
      const repeated = status.lastError?.code === code && recent(status.lastError?.at)
      if (code && !repeated) await record({ lastError: { code, at } })
      throw error
    }
  }

  /** Lê as escutas recentes. Erro de rede ou resposta fora do formato vira falha de troca. */
  async function fetchListens(username: string, count: number, before?: number): Promise<unknown> {
    let response: HttpResponseLike
    try {
      response = await deps.fetch(listensUrl(username, count, before), {
        method: 'GET',
        headers: listensHeaders(),
      })
    } catch {
      throw new IntegrationError('integration.exchange_failed')
    }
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
    const connectedAt = deps.now().toISOString()
    const status: IntegrationStatus = {
      provider: 'listenbrainz',
      connected: true,
      connectedAt,
      account: input.username,
      scopes: [],
      issue: null,
      lastSuccessAt: connectedAt,
      lastError: null,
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
    const account = status.account
    return tracked(uid, status, async () => {
      const body = await fetchListens(account, input.count ?? 10, input.before)
      if (!hasListensPayload(body)) throw new IntegrationError('integration.exchange_failed')
      return { username: account, listens: parseListens(body) }
    })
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
      const current = await deps.store.getConnection(uid, 'spotify')
      const scopes = spotifyScopesFor(current?.scopes ?? [], input.access).join(' ')
      const state = deps.randomId()
      await deps.store.savePending(`spotify_${state}`, {
        uid,
        provider: 'spotify',
        data: { redirectUri: callback, scopes },
        expiresAt: expiry(now),
      })
      return {
        url: spotifyAuthorizeUrl({
          clientId: config.spotify.clientId,
          redirectUri: callback,
          state,
          scope: scopes,
        }),
      }
    }

    if (input.provider === 'google-calendar') {
      requireSet([config.google.clientId, config.google.clientSecret])
      const state = deps.randomId()
      await deps.store.savePending(`google_${state}`, {
        uid,
        provider: 'google-calendar',
        data: { redirectUri: callback },
        expiresAt: expiry(now),
      })
      return {
        url: googleAuthorizeUrl({
          clientId: config.google.clientId,
          redirectUri: callback,
          state,
          scope: GOOGLE_CALENDAR_SCOPE,
        }),
      }
    }

    if (input.provider === 'gmail') {
      const { clientId } = gmailConfig()
      const state = deps.randomId()
      await deps.store.savePending(`gmail_${state}`, {
        uid,
        provider: 'gmail',
        data: { redirectUri: callback },
        expiresAt: expiry(now),
      })
      const scope = `${GMAIL_READ_SCOPE} ${GMAIL_DRAFT_SCOPE}`
      return { url: googleAuthorizeUrl({ clientId, redirectUri: callback, state, scope }) }
    }

    if (input.provider === 'github') {
      const { clientId } = githubConfig()
      const state = deps.randomId()
      // O PKCE exige pelo menos 43 caracteres; um identificador só tem 32.
      const verifier = `${deps.randomId()}${deps.randomId()}`
      await deps.store.savePending(`github_${state}`, {
        uid,
        provider: 'github',
        data: { redirectUri: callback, verifier },
        expiresAt: expiry(now),
      })
      return { url: githubAuthorizeUrl({ clientId, redirectUri: callback, state, verifier }) }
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
      // Antes de gastar a autorização, que serve uma vez só.
      await checkSpotifyPause()
      const pending = await takeValid(`spotify_${input.state}`, uid, 'spotify', now)
      requireSet([config.spotify.clientId, config.spotify.clientSecret])
      const body = await sendJson(
        spotifyTokenRequest({
          code: input.code,
          redirectUri: pending.data['redirectUri'] ?? '',
          clientId: config.spotify.clientId,
          clientSecret: config.spotify.clientSecret,
        }),
        spotifyFetch,
      )
      const accessToken = stringField(body, 'access_token')
      if (!accessToken) throw new IntegrationError('integration.exchange_failed')
      const scopes = scopesFrom(body['scope'], (pending.data['scopes'] ?? '').split(' '))
      return save(
        uid,
        {
          provider: 'spotify',
          connected: true,
          connectedAt,
          account: null,
          scopes,
          issue: null,
          lastSuccessAt: null,
          lastError: null,
        },
        {
          accessToken,
          refreshToken: stringField(body, 'refresh_token') ?? '',
          expiresAt: expiresAt(now, body),
        },
      )
    }

    if (input.provider === 'google-calendar') {
      const pending = await takeValid(`google_${input.state}`, uid, 'google-calendar', now)
      requireSet([config.google.clientId, config.google.clientSecret])
      const body = await sendJson(
        googleTokenRequest({
          code: input.code,
          redirectUri: pending.data['redirectUri'] ?? '',
          ...config.google,
        }),
      )
      const accessToken = stringField(body, 'access_token')
      const refreshToken = stringField(body, 'refresh_token')
      if (!accessToken || !refreshToken) throw new IntegrationError('integration.exchange_failed')
      const scopes = scopesFrom(body['scope'], [])
      // No Google, a pessoa pode concluir a autorização com a permissão desmarcada.
      if (!scopes.includes(GOOGLE_CALENDAR_SCOPE)) {
        await revokeGoogle(uid, refreshToken)
        throw new IntegrationError(
          'integration.scope_missing',
          'A permissão para ver os eventos não foi marcada no Google. Conecte de novo e marque-a.',
        )
      }
      // Antes de gravar: a tela aberta em outra aba lê assim que a conexão aparece. O que uma leitura
      // atrasada da conta anterior deixar, a primeira leitura completa apaga.
      await deps.store.clearEvents(uid, 'google-calendar')
      return save(
        uid,
        {
          provider: 'google-calendar',
          connected: true,
          connectedAt,
          account: null,
          scopes,
          issue: null,
          lastSuccessAt: null,
          lastError: null,
        },
        // Substitui tudo, inclusive o ponto de sincronização de uma conta anterior.
        { accessToken, refreshToken, expiresAt: expiresAt(now, body) },
      )
    }

    if (input.provider === 'github') return completeGitHub(uid, input, now)
    if (input.provider === 'gmail') return completeGmail(uid, input, now)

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
    return save(
      uid,
      {
        provider: 'discogs',
        connected: true,
        connectedAt,
        account: null,
        scopes: [],
        issue: null,
        lastSuccessAt: null,
        lastError: null,
      },
      { accessToken, accessSecret },
    )
  }

  async function save(
    uid: string,
    status: IntegrationStatus,
    secret: Record<string, string>,
  ): Promise<IntegrationStatus> {
    await deps.store.saveConnection(uid, status, secret)
    return status
  }

  // ---------- Spotify: leitura, controle e renovação de token (seção 3) ----------

  function expiresAt(now: Date, body: Record<string, unknown>): string {
    // Valor ausente ou inválido vira uma hora, para a data de expiração nunca ser inválida.
    const parsed = Number(body['expires_in'])
    const seconds = Number.isFinite(parsed) && parsed > 0 ? parsed : 3600
    return new Date(now.getTime() + seconds * 1000).toISOString()
  }

  /** Chamada à API do Spotify com o token. 204 (sem conteúdo) vira nulo. */
  async function spotifyRequest(
    method: 'GET' | 'PUT' | 'POST',
    url: string,
    token: string,
    command = false,
    body?: unknown,
  ): Promise<unknown> {
    const response = await spotifyFetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (response.status === 204) return null
    if (!response.ok) throw new IntegrationError(spotifyFailure(response.status ?? 0, command))
    const text = await response.text()
    if (text === '') return null
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new IntegrationError('integration.exchange_failed')
    }
  }

  /** Token pronto para uso. Renova no backend quando perto de expirar; renovação recusada pede nova conexão. */
  async function spotifyToken(uid: string, status: IntegrationStatus): Promise<string> {
    if (status.issue === 'reauth') throw new IntegrationError('integration.reauth')
    const secret = await deps.store.getSecret(uid, 'spotify')
    if (!secret?.['accessToken'] || !secret['refreshToken']) {
      throw new IntegrationError('integration.reauth')
    }
    if (Date.parse(secret['expiresAt'] ?? '') - REFRESH_MARGIN_MS > deps.now().getTime()) {
      return secret['accessToken']
    }
    const config = deps.config().spotify
    requireSet([config.clientId, config.clientSecret])
    const request = spotifyRefreshRequest({
      refreshToken: secret['refreshToken'],
      clientId: config.clientId,
      clientSecret: config.clientSecret,
    })
    const response = await spotifyFetch(request.url, {
      method: 'POST',
      headers: request.headers,
      ...(request.body === undefined ? {} : { body: request.body }),
    })
    if (!response.ok) {
      // Outra chamada pode ter renovado e trocado o refresh token enquanto esta esperava.
      const latest = await deps.store.getSecret(uid, 'spotify')
      if (latest?.['refreshToken'] && latest['refreshToken'] !== secret['refreshToken']) {
        return latest['accessToken'] ?? ''
      }
      if (response.status === 400 || response.status === 401) {
        await deps.store.updateConnection(uid, status, { issue: 'reauth' })
        throw new IntegrationError('integration.reauth')
      }
      throw new IntegrationError('integration.exchange_failed')
    }
    const body = await parseJsonObject(response)
    const accessToken = stringField(body, 'access_token')
    if (!accessToken) throw new IntegrationError('integration.exchange_failed')
    const scopes = scopesFrom(body['scope'], status.scopes)
    await deps.store.updateConnection(
      uid,
      status,
      { scopes, issue: null },
      {
        ...secret,
        accessToken,
        refreshToken: stringField(body, 'refresh_token') ?? secret['refreshToken'],
        expiresAt: expiresAt(deps.now(), body),
      },
    )
    return accessToken
  }

  /**
   * Últimas leituras, por conta. A chave leva `connectedAt`: outra conta do LifeOS, ou outra conta
   * do Spotify na mesma pessoa, nunca recebe a resposta da anterior.
   * shortcut: memória por instância da função; levar ao Firestore se os 429 continuarem.
   */
  const readings = new Map<string, { value: unknown; until: number }>()

  function readingKey(uid: string, status: IntegrationStatus, kind: string): string {
    return `${uid}|${status.connectedAt}|${kind}`
  }

  function remember(key: string, value: unknown): void {
    if (readings.size >= 500) readings.clear()
    readings.set(key, { value, until: deps.now().getTime() + SPOTIFY_CACHE_MS })
  }

  function forget(uid: string): void {
    for (const key of readings.keys()) if (key.startsWith(`${uid}|`)) readings.delete(key)
  }

  /** Leitura do Spotify com memória curta. Depois de uma falha, sempre lê de novo. */
  async function readSpotify<T>(
    uid: string,
    status: IntegrationStatus,
    kind: string,
    work: (token: string) => Promise<T>,
  ): Promise<T> {
    const key = readingKey(uid, status, kind)
    const known = readings.get(key)
    if (known && known.until > deps.now().getTime() && !status.lastError) return known.value as T
    const value = await tracked(uid, status, async () => {
      await checkSpotifyPause()
      return work(await spotifyToken(uid, status))
    })
    remember(key, value)
    return value
  }

  function requireScopes(status: IntegrationStatus, required: readonly string[]): void {
    if (status.issue === 'reauth') throw new IntegrationError('integration.reauth')
    if (!required.every((scope) => status.scopes.includes(scope))) {
      throw new IntegrationError('integration.scope_missing')
    }
  }

  /**
   * Foto do artista. É um extra: falha vira "sem foto" e nunca derruba a reprodução. A memória evita
   * repetir a busca a cada atualização da tela (30 s).
   * shortcut: memória por instância da função; guardar no Firestore se o limite do Spotify apertar.
   */
  const artistImages = new Map<string, { url: string | null; until: number }>()
  async function artistImage(token: string, id: string): Promise<string | null> {
    const now = deps.now().getTime()
    const known = artistImages.get(id)
    if (known && known.until > now) return known.url
    let url: string | null = null
    let minutes = 10
    try {
      url = parseArtistImage(await spotifyRequest('GET', spotifyArtistUrl(id), token))
      minutes = 24 * 60
    } catch {
      // Sem foto por 10 minutos.
    }
    if (artistImages.size >= 500) artistImages.clear()
    artistImages.set(id, { url, until: now + minutes * 60_000 })
    return url
  }

  /** Lê a reprodução atual; sem ela, a última faixa do histórico. Só chama o histórico se preciso. */
  async function readPlayback(token: string, canControl: boolean): Promise<SpotifyPlayback> {
    const current: CurrentSnapshot | null = parseCurrentlyPlaying(
      await spotifyRequest('GET', spotifyCurrentlyPlayingUrl, token),
    )
    const recent: RecentSnapshot | null = current
      ? null
      : parseRecent(await spotifyRequest('GET', spotifyRecentUrl(1), token))
    const shown = current ?? recent
    if (shown?.artistId && shown.track.mainArtist) {
      shown.track.mainArtist.imageUrl = await artistImage(token, shown.artistId)
    }
    return playbackState({
      current,
      recent,
      fetchedAt: deps.now().toISOString(),
      canControl,
    })
  }

  /** 'scope' ou 'reauth' quando a conexão precisa de atenção; nulo para os demais erros. */
  function issueOf(error: unknown): 'scope' | 'reauth' | null {
    if (!(error instanceof IntegrationError)) return null
    if (error.code === 'integration.scope_missing') return 'scope'
    if (error.code === 'integration.reauth') return 'reauth'
    return null
  }

  /**
   * Estado do Spotify para a tela. Sem conexão, responde sem chamar o Spotify. Falta de permissão
   * ou conexão recusada voltam como `issue`, para a tela pedir a reconexão sem tratar erro.
   */
  async function spotifyPlayback(uid: string): Promise<SpotifyPlayback> {
    const now = deps.now().toISOString()
    const status = await deps.store.getConnection(uid, 'spotify')
    if (!status) return disconnectedPlayback(now)
    try {
      requireScopes(status, SPOTIFY_READ_SCOPES)
      return await readSpotify(uid, status, 'playback', (token) =>
        readPlayback(token, status.scopes.includes(SPOTIFY_CONTROL_SCOPE)),
      )
    } catch (error) {
      const issue = issueOf(error)
      if (issue) return { ...disconnectedPlayback(now), connected: true, issue }
      throw error
    }
  }

  /** Faixas recentes (mais novas primeiro). Sem conexão, lista vazia sem chamar o Spotify. */
  async function spotifyRecent(uid: string, input: SpotifyRecentInput): Promise<SpotifyRecent> {
    const status = await deps.store.getConnection(uid, 'spotify')
    if (!status) return { connected: false, items: [], issue: null }
    try {
      requireScopes(status, SPOTIFY_READ_SCOPES)
      const count = input.count ?? 10
      const body = await readSpotify(uid, status, `recent-${count}`, (token) =>
        spotifyRequest('GET', spotifyRecentUrl(count), token),
      )
      const items = parseRecentList(body).map((entry) => ({
        playedAt: entry.playedAt,
        track: entry.track,
      }))
      return { connected: true, items, issue: null }
    } catch (error) {
      const issue = issueOf(error)
      if (issue) return { connected: true, items: [], issue }
      throw error
    }
  }

  /** Play, pausa, próxima ou anterior no dispositivo ativo. Confere o estado depois do comando. */
  async function spotifyControl(uid: string, input: SpotifyControlInput): Promise<SpotifyPlayback> {
    const status = await deps.store.getConnection(uid, 'spotify')
    if (!status) throw new IntegrationError('integration.not_connected')
    requireScopes(status, [...SPOTIFY_READ_SCOPES, SPOTIFY_CONTROL_SCOPE])
    return tracked(uid, status, async () => {
      await checkSpotifyPause()
      const token = await spotifyToken(uid, status)
      const command = SPOTIFY_COMMANDS[input.action]
      const body = input.trackId ? { uris: [`spotify:track:${input.trackId}`] } : undefined
      await spotifyRequest(command.method, command.url, token, true, body)
      forget(uid)
      const playback = await readPlayback(token, true)
      remember(readingKey(uid, status, 'playback'), playback)
      return playback
    })
  }

  // ---------- Discogs: metadados de discos (ADR-114) ----------

  /** Lançamentos com este código de barras. Só o código sai do app; a assinatura usa a conta conectada. */
  async function discogsSearch(uid: string, barcode: string): Promise<DiscogsSearch> {
    const status = await deps.store.getConnection(uid, 'discogs')
    if (!status) {
      throw new IntegrationError(
        'integration.not_connected',
        'Conecte o Discogs em Configurações para buscar discos.',
      )
    }
    const { consumerKey, consumerSecret } = deps.config().discogs
    requireSet([consumerKey, consumerSecret])
    const refused = () =>
      new IntegrationError(
        'integration.reauth',
        'A conexão com o Discogs foi recusada. Conecte de novo em Configurações.',
      )
    return tracked(uid, status, async () => {
      const secret = await deps.store.getSecret(uid, 'discogs')
      if (!secret?.['accessToken'] || !secret['accessSecret']) throw refused()
      const unavailable = () =>
        new IntegrationError(
          'integration.exchange_failed',
          'O Discogs não respondeu. Tente de novo ou preencha à mão.',
        )
      const request = discogsSearchRequest({
        consumerKey,
        consumerSecret,
        token: secret['accessToken'],
        tokenSecret: secret['accessSecret'],
        barcode,
        limit: DISCOGS_RESULTS_MAX,
        nonce: deps.nonce(),
      })
      let response: HttpResponseLike
      try {
        response = await deps.fetch(request.url, {
          method: request.method,
          headers: request.headers,
        })
      } catch {
        throw unavailable()
      }
      if (response.status === 401) throw refused()
      // shortcut: sem pausa gravada, porque cada busca é um clique; usar a do ADR-110 se houver lote.
      if (response.status === 429) {
        throw new IntegrationError(
          'integration.rate_limited',
          'O Discogs limitou as consultas. Tente de novo em um minuto.',
        )
      }
      if (!response.ok) throw unavailable()
      const body = await parseJsonObject(response).catch(() => null)
      const releases = body && parseDiscogsSearch(body)
      if (!releases) throw unavailable()
      return { releases }
    })
  }

  // ---------- Google Calendar: leitura de eventos (ADR-142) ----------

  const googleErrors = (label: string) => ({
    reauth: () =>
      new IntegrationError(
        'integration.reauth',
        `A conexão com o ${label} expirou ou foi recusada. Conecte de novo em Configurações.`,
      ),
    limited: () =>
      new IntegrationError(
        'integration.rate_limited',
        `O ${label} limitou as consultas. Tente de novo em alguns minutos.`,
      ),
    unavailable: () =>
      new IntegrationError(
        'integration.exchange_failed',
        `O ${label} não respondeu. Tente de novo.`,
      ),
  })
  const googleError = googleErrors('Google Calendar')
  const gmailError = googleErrors('Gmail')

  async function googleFetch(url: string, init: Parameters<FetchLike>[1], errors = googleError) {
    try {
      const response = await deps.fetch(url, init)
      return { ok: response.ok, status: response.status, body: await response.text() }
    } catch {
      throw errors.unavailable()
    }
  }

  function googleJson(text: string, errors = googleError): Record<string, unknown> {
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>
    } catch {
      // Fora do formato: falha abaixo.
    }
    throw errors.unavailable()
  }

  /**
   * Revoga no Google. Falha não impede desconectar: os tokens daqui são apagados de qualquer jeito.
   * O Google retira de uma vez tudo o que a pessoa liberou ao projeto (ADR-147): com outra conexão
   * dele em uso, não revoga, para não derrubá-la. `leaving` é a conexão que está saindo.
   */
  async function revokeGoogle(
    uid: string,
    token: string,
    leaving?: 'google-calendar' | 'gmail',
  ): Promise<void> {
    for (const provider of ['google-calendar', 'gmail'] as const) {
      const status = provider === leaving ? null : await deps.store.getConnection(uid, provider)
      if (status && status.issue !== 'reauth') return
    }
    try {
      await send(googleRevokeRequest(token))
    } catch {
      // Token já revogado ou Google fora do ar.
    }
  }

  async function googleToken(
    uid: string,
    status: IntegrationStatus,
    secret: Record<string, string>,
  ): Promise<string> {
    const { accessToken, refreshToken } = secret
    if (status.issue === 'reauth' || !accessToken || !refreshToken) throw googleError.reauth()
    if (Date.parse(secret['expiresAt'] ?? '') - REFRESH_MARGIN_MS > deps.now().getTime()) {
      return accessToken
    }
    const config = deps.config().google
    requireSet([config.clientId, config.clientSecret])
    const renewed = await renewGoogle(uid, status, { refreshToken, ...config }, googleError)
    await deps.store.updateConnection(uid, status, {}, renewed)
    return renewed.accessToken
  }

  /** Token novo para o Calendar ou o Gmail. O de renovação continua o mesmo. */
  async function renewGoogle(
    uid: string,
    status: IntegrationStatus,
    client: { clientId: string; clientSecret: string; refreshToken: string },
    errors: typeof googleError,
  ): Promise<{ accessToken: string; expiresAt: string }> {
    const { url, ...init } = googleRefreshRequest(client)
    const response = await googleFetch(url, init, errors)
    if (!response.ok) {
      // Só `invalid_grant` diz que o acesso acabou. Outro 400 ou 401 é problema do cliente OAuth.
      if (!response.body.includes('invalid_grant')) throw errors.unavailable()
      await deps.store.updateConnection(uid, status, { issue: 'reauth' })
      throw errors.reauth()
    }
    const body = googleJson(response.body, errors)
    const accessToken = stringField(body, 'access_token')
    if (!accessToken) throw errors.unavailable()
    return { accessToken, expiresAt: expiresAt(deps.now(), body) }
  }

  /** Páginas por leitura. Passar disso indica resposta em laço, não uma agenda grande. */
  const GOOGLE_PAGES_MAX = 20

  /**
   * Copia os eventos para a conta. A primeira leitura traz o período inteiro; as seguintes, só o que
   * mudou. O ponto de sincronização é gravado por último: uma falha no meio repete a mesma leitura.
   */
  async function googleCalendarSync(uid: string): Promise<{ connected: boolean }> {
    const status = await deps.store.getConnection(uid, 'google-calendar')
    if (!status) return { connected: false }
    return tracked(uid, status, async () => {
      const secret = (await deps.store.getSecret(uid, 'google-calendar')) ?? {}
      const token = await googleToken(uid, status, secret)
      const now = deps.now()
      const full = !secret['syncToken'] || needsFullSync(secret['fullSyncAt'], now)
      const changed =
        (full ? null : await readGoogle(token, secret['syncToken'], secret)) ??
        (await readGoogle(token, undefined, syncWindowAt(now)))
      // Nulo só acontece com ponto de sincronização vencido, que a leitura completa não usa.
      if (!changed) throw googleError.unavailable()
      await deps.store.writeEvents(
        uid,
        { provider: 'google-calendar', connectedAt: status.connectedAt },
        changed,
      )
      await deps.store.updateConnection(
        uid,
        status,
        changed.account ? { account: changed.account } : {},
        {
          syncToken: changed.syncToken,
          ...(changed.replace
            ? { fullSyncAt: now.toISOString(), from: changed.window.from, to: changed.window.to }
            : {}),
        },
      )
      return { connected: true }
    })
  }

  /** Uma leitura com todas as páginas. Nula quando o Google recusa o ponto de sincronização (410). */
  async function readGoogle(
    token: string,
    syncToken: string | undefined,
    period: { from?: string; to?: string },
  ) {
    const window = { from: period.from ?? '', to: period.to ?? '' }
    // Um evento pode mudar entre páginas: a última versão recebida vale.
    const latest = new Map<string, CalendarEvent | null>()
    let account: string | null = null
    let pageToken: string | undefined
    for (let count = 0; count < GOOGLE_PAGES_MAX; count += 1) {
      const response = await googleFetch(googleEventsUrl({ window, syncToken, pageToken }), {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (response.status === 410 && syncToken) return null
      if (response.status === 401) throw googleError.reauth()
      if (isGoogleRateLimit(response.status, response.body)) throw googleError.limited()
      if (!response.ok) throw googleError.unavailable()
      const page = parseGooglePage(googleJson(response.body), window)
      if (!page) throw googleError.unavailable()
      account = page.account ?? account
      for (const event of page.events) latest.set(event.id, event)
      for (const id of page.removed) latest.set(id, null)
      if (page.nextSyncToken) {
        const entries = [...latest]
        return {
          account,
          window,
          syncToken: page.nextSyncToken,
          replace: !syncToken,
          events: entries.flatMap(([, event]) => (event ? [event] : [])),
          removed: entries.flatMap(([id, event]) => (event ? [] : [id])),
        }
      }
      if (!page.nextPageToken) break
      pageToken = page.nextPageToken
    }
    throw googleError.unavailable()
  }

  // ---------- iCloud: leitura de eventos por CalDAV (ADR-143) ----------

  interface ICloudAccount {
    email: string
    password: string
    home: string
    addresses: string[]
  }

  const icloudError = {
    limited: () =>
      new IntegrationError(
        'integration.rate_limited',
        'O iCloud limitou as consultas. Tente de novo em alguns minutos.',
      ),
    unavailable: () =>
      new IntegrationError('integration.exchange_failed', 'O iCloud não respondeu. Tente de novo.'),
    reauth: () =>
      new IntegrationError(
        'integration.reauth',
        'O iCloud recusou a senha de app. Conecte de novo em Configurações.',
      ),
  }

  function icloudKey(): string {
    const key = deps.config().icloud.credentialKey
    if (!deps.cipher.isKey(key)) throw new IntegrationError('integration.not_configured')
    return key
  }

  const icloudContext = (uid: string, connectedAt: string) => `${uid}|icloud|${connectedAt}`

  /** Nunca segue redirecionamento: a senha só vai aos endereços conferidos em `icloudUrl`. */
  async function icloudSend(
    request: DavRequest,
    account: Pick<ICloudAccount, 'email' | 'password'>,
  ): Promise<string> {
    const { url, method, headers, body } = request
    const basic = Buffer.from(`${account.email}:${account.password}`).toString('base64')
    let response: HttpResponseLike
    let content: string
    try {
      response = await deps.fetch(url, {
        method,
        headers: { ...headers, Authorization: `Basic ${basic}` },
        body,
        redirect: 'manual',
      })
      content = await response.text()
    } catch {
      throw icloudError.unavailable()
    }
    if (response.status === 401) throw new IntegrationError('integration.invalid_credentials')
    if (response.status === 429 || response.status === 503) throw icloudError.limited()
    if (!response.ok) throw icloudError.unavailable()
    return content
  }

  /** Confere a senha de app no iCloud, acha os calendários e guarda tudo cifrado. */
  async function connectICloud(uid: string, input: ConnectICloudInput): Promise<IntegrationStatus> {
    const key = icloudKey()
    const principal = parsePrincipal(await icloudSend(principalRequest(), input))
    if (!principal) throw icloudError.unavailable()
    const found = parseHome(await icloudSend(homeRequest(principal), input), principal)
    if (!found) throw icloudError.unavailable()
    const connectedAt = deps.now().toISOString()
    const account: ICloudAccount = {
      ...input,
      home: found.home,
      addresses: [...new Set([...found.addresses, `mailto:${input.email.toLowerCase()}`])],
    }
    await deps.store.clearEvents(uid, 'icloud')
    return save(
      uid,
      {
        provider: 'icloud',
        connected: true,
        connectedAt,
        account: input.email,
        scopes: [],
        issue: null,
        lastSuccessAt: null,
        lastError: null,
      },
      {
        credential: deps.cipher.seal(JSON.stringify(account), key, icloudContext(uid, connectedAt)),
      },
    )
  }

  /**
   * Copia os eventos do período. Se nenhum calendário mudou desde a última leitura, para na lista de
   * calendários. Uma vez por dia lê tudo, para o período andar.
   */
  async function icloudSync(uid: string, timeZone: string): Promise<{ connected: boolean }> {
    const status = await deps.store.getConnection(uid, 'icloud')
    if (!status) return { connected: false }
    return tracked(uid, status, async () => {
      if (status.issue === 'reauth') throw icloudError.reauth()
      const key = icloudKey()
      const secret = (await deps.store.getSecret(uid, 'icloud')) ?? {}
      const opened = deps.cipher.open(
        secret['credential'] ?? '',
        key,
        icloudContext(uid, status.connectedAt),
      )
      const refused = async () => {
        // Para de tentar: insistir com uma senha revogada só gera recusas na conta da pessoa.
        await deps.store.updateConnection(uid, status, { issue: 'reauth' })
        return icloudError.reauth()
      }
      if (!opened) throw await refused()
      const account = JSON.parse(opened) as ICloudAccount
      try {
        await copyICloud(uid, status, account, secret, timeZone)
      } catch (error) {
        const denied =
          error instanceof IntegrationError && error.code === 'integration.invalid_credentials'
        throw denied ? await refused() : error
      }
      return { connected: true }
    })
  }

  async function copyICloud(
    uid: string,
    status: IntegrationStatus,
    account: ICloudAccount,
    secret: Record<string, string>,
    timeZone: string,
  ): Promise<void> {
    const now = deps.now()
    const calendars = parseCalendars(
      await icloudSend(calendarsRequest(account.home), account),
      account.home,
    )
    if (!calendars) throw icloudError.unavailable()
    const fingerprint = calendarsFingerprint(calendars, timeZone)
    const age = now.getTime() - Date.parse(secret['readAt'] ?? '')
    if (fingerprint && fingerprint === secret['fingerprint'] && age < DAY_MS) return

    const window = syncWindowAt(now)
    // O mesmo convite pode estar em dois calendários: o id igual deixa só um.
    const events = new Map<string, CalendarEvent>()
    for (const calendar of calendars) {
      const files = parseCalendarData(
        await icloudSend(eventsRequest(calendar.url, window), account),
      )
      if (!files) throw icloudError.unavailable()
      for (const file of files) {
        const context = { window, timeZone, addresses: account.addresses }
        for (const event of parseICloudEvents(file, context)) events.set(event.id, event)
      }
    }
    await deps.store.writeEvents(
      uid,
      { provider: 'icloud', connectedAt: status.connectedAt },
      { events: [...events.values()], removed: [], replace: true },
    )
    // Por último: uma falha no meio repete a leitura inteira.
    await deps.store.updateConnection(uid, status, {}, { fingerprint, readAt: now.toISOString() })
  }

  // ---------- GitHub: issues e PRs, só leitura (ADR-146) ----------

  /** Páginas de 100 por leitura: 500 repositórios para escolher e 300 itens abertos em cada um. */
  const GITHUB_REPOSITORY_PAGES = 5
  const GITHUB_ITEM_PAGES = 3

  const githubError = {
    connect: () =>
      new IntegrationError(
        'integration.not_connected',
        'Conecte o GitHub em Configurações para escolher os repositórios.',
      ),
    reauth: () =>
      new IntegrationError(
        'integration.reauth',
        'A conexão com o GitHub expirou ou foi recusada. Conecte de novo em Configurações.',
      ),
    limited: () =>
      new IntegrationError(
        'integration.rate_limited',
        'O GitHub limitou as consultas. Tente de novo em alguns minutos.',
      ),
    unavailable: () =>
      new IntegrationError('integration.exchange_failed', 'O GitHub não respondeu. Tente de novo.'),
  }

  function githubConfig(): IntegrationConfig['github'] {
    const config = deps.config().github
    requireSet([config.clientId, config.clientSecret])
    if (!deps.cipher.isKey(config.credentialKey)) {
      throw new IntegrationError('integration.not_configured')
    }
    return config
  }

  const githubContext = (uid: string, connectedAt: string) => `${uid}|github|${connectedAt}`

  /** Tokens cifrados. Sem token de renovação, o acesso não expira. */
  function sealGitHub(uid: string, connectedAt: string, body: Record<string, unknown>) {
    const accessToken = stringField(body, 'access_token')
    if (!accessToken) throw githubError.unavailable()
    const refreshToken = stringField(body, 'refresh_token') ?? ''
    return {
      accessToken,
      secret: {
        credential: deps.cipher.seal(
          JSON.stringify({ accessToken, refreshToken }),
          githubConfig().credentialKey,
          githubContext(uid, connectedAt),
        ),
        expiresAt: expiresAt(deps.now(), body),
      },
    }
  }

  async function githubSend({ url, ...init }: HttpRequest) {
    try {
      const response = await deps.fetch(url, init)
      const { ok, status, headers } = response
      return { ok, status, headers, content: await response.text() }
    } catch {
      throw githubError.unavailable()
    }
  }

  function githubJson(content: string): unknown {
    try {
      return JSON.parse(content) as unknown
    } catch {
      throw githubError.unavailable()
    }
  }

  /** Lê um endereço da API. Nulo quando o GitHub nega só aquele endereço. */
  async function githubGet(path: string, token: string): Promise<unknown> {
    const response = await githubSend(githubRead(path, token))
    if (response.status === 401) throw githubError.reauth()
    if (isGitHubRateLimit(response.status, response.headers)) throw githubError.limited()
    if ([403, 404, 410, 451].includes(response.status ?? 0)) return null
    if (!response.ok) throw githubError.unavailable()
    return githubJson(response.content)
  }

  /** Páginas até acabar ou chegar ao limite. Nula quando o GitHub nega o acesso. */
  async function githubPages(
    path: (page: number) => string,
    token: string,
    limit: number,
  ): Promise<{ entries: unknown[]; truncated: boolean } | null> {
    const entries: unknown[] = []
    for (let page = 1; page <= limit; page += 1) {
      const body = await githubGet(path(page), token)
      if (body === null) return null
      if (!Array.isArray(body)) throw githubError.unavailable()
      entries.push(...(body as unknown[]))
      if (body.length < GITHUB_PAGE_SIZE) return { entries, truncated: false }
    }
    return { entries, truncated: true }
  }

  /** Falha não impede desconectar: os tokens daqui são apagados de qualquer jeito. */
  async function revokeGitHub(accessToken: string): Promise<void> {
    try {
      await githubSend(githubRevokeRequest({ ...githubConfig(), accessToken }))
    } catch {
      // Já revogado, GitHub fora do ar ou aplicativo sem configuração.
    }
  }

  async function completeGitHub(
    uid: string,
    input: { code: string; state: string },
    now: Date,
  ): Promise<IntegrationStatus> {
    const pending = await takeValid(`github_${input.state}`, uid, 'github', now)
    const body = await sendJson(
      githubTokenRequest({
        ...githubConfig(),
        code: input.code,
        redirectUri: pending.data['redirectUri'] ?? '',
        verifier: pending.data['verifier'] ?? '',
      }),
    )
    const connectedAt = now.toISOString()
    const { accessToken, secret } = sealGitHub(uid, connectedAt, body)
    const granted = body['scope']
    const scopes = typeof granted === 'string' ? granted.split(/[\s,]+/).filter(Boolean) : []
    let account: string | null
    try {
      if (!scopes.includes(GITHUB_SCOPE)) {
        throw new IntegrationError(
          'integration.scope_missing',
          'O GitHub não liberou a leitura dos repositórios. Conecte de novo.',
        )
      }
      account = parseGitHubAccount(await githubGet('/user', accessToken))
      if (!account) throw githubError.unavailable()
    } catch (error) {
      // Não deixa para trás um acesso que o LifeOS não vai usar.
      await revokeGitHub(accessToken)
      throw error
    }
    // Reconectar a mesma conta mantém a escolha; outra conta começa do zero.
    const before = await deps.store.getConnection(uid, 'github')
    const chosen =
      before?.account === account
        ? (await deps.store.getSecret(uid, 'github'))?.['repositories']
        : ''
    return save(
      uid,
      {
        provider: 'github',
        connected: true,
        connectedAt,
        account,
        scopes,
        issue: null,
        lastSuccessAt: null,
        lastError: null,
      },
      { ...secret, repositories: chosen ?? '' },
    )
  }

  function openGitHub(uid: string, status: IntegrationStatus, secret: Record<string, string>) {
    const opened = deps.cipher.open(
      secret['credential'] ?? '',
      githubConfig().credentialKey,
      githubContext(uid, status.connectedAt),
    )
    return opened ? (JSON.parse(opened) as { accessToken: string; refreshToken: string }) : null
  }

  async function refuseGitHub(uid: string, status: IntegrationStatus): Promise<IntegrationError> {
    await deps.store.updateConnection(uid, status, { issue: 'reauth' })
    return githubError.reauth()
  }

  /**
   * Cada renovação invalida o token de renovação anterior: a página e o cartão do Hoje abertos juntos
   * dividem a mesma chamada.
   * shortcut: vale por instância da função; em outra, a leitura que perder a corrida falha uma vez, e
   * a gravação da que venceu limpa o aviso. Usar uma trava no Firestore se isso aparecer no uso.
   */
  const githubRenewals = new Map<string, Promise<string>>()

  async function githubToken(uid: string, status: IntegrationStatus): Promise<string> {
    if (status.issue === 'reauth') throw githubError.reauth()
    const key = githubContext(uid, status.connectedAt)
    const running = githubRenewals.get(key)
    if (running) return running
    const secret = (await deps.store.getSecret(uid, 'github')) ?? {}
    const tokens = openGitHub(uid, status, secret)
    if (!tokens) throw await refuseGitHub(uid, status)
    const fresh = Date.parse(secret['expiresAt'] ?? '') - REFRESH_MARGIN_MS > deps.now().getTime()
    if (fresh || !tokens.refreshToken) return tokens.accessToken
    const renewal =
      githubRenewals.get(key) ??
      renewGitHub(uid, status, tokens.refreshToken).finally(() => githubRenewals.delete(key))
    githubRenewals.set(key, renewal)
    return renewal
  }

  async function renewGitHub(
    uid: string,
    status: IntegrationStatus,
    refreshToken: string,
  ): Promise<string> {
    const response = await githubSend(githubRefreshRequest({ ...githubConfig(), refreshToken }))
    const body = githubJson(response.content) as Record<string, unknown> | null
    // O GitHub responde às recusas com 200 e o motivo no corpo.
    if (body?.['error'] === 'bad_refresh_token') {
      const latest = openGitHub(uid, status, (await deps.store.getSecret(uid, 'github')) ?? {})
      if (latest && latest.refreshToken !== refreshToken) return latest.accessToken
      throw await refuseGitHub(uid, status)
    }
    if (!response.ok || !body) throw githubError.unavailable()
    const { accessToken, secret } = sealGitHub(uid, status.connectedAt, body)
    await deps.store.updateConnection(uid, status, { issue: null }, secret)
    return accessToken
  }

  async function chosenRepositories(uid: string): Promise<string[]> {
    const stored = (await deps.store.getSecret(uid, 'github'))?.['repositories']
    return stored ? (JSON.parse(stored) as string[]) : []
  }

  async function githubRepositories(uid: string): Promise<GitHubRepositories> {
    const status = await deps.store.getConnection(uid, 'github')
    if (!status) throw githubError.connect()
    return tracked(uid, status, async () => {
      const token = await githubToken(uid, status)
      const read = await githubPages(githubRepositoriesPath, token, GITHUB_REPOSITORY_PAGES)
      if (!read) throw githubError.unavailable()
      return {
        available: parseGitHubRepositories(read.entries),
        selected: await chosenRepositories(uid),
        truncated: read.truncated,
      }
    })
  }

  /** Só guarda os nomes. O que a conta não alcança é recusado pelo GitHub na leitura. */
  async function saveGitHubRepositories(uid: string, repositories: string[]): Promise<void> {
    const status = await deps.store.getConnection(uid, 'github')
    if (!status) throw githubError.connect()
    await deps.store.updateConnection(
      uid,
      status,
      {},
      { repositories: JSON.stringify(repositories) },
    )
  }

  /** Issues e PRs abertos dos repositórios escolhidos. Um repositório negado não derruba os outros. */
  async function githubOverview(uid: string): Promise<GitHubOverview> {
    const status = await deps.store.getConnection(uid, 'github')
    const empty = { repositories: [], items: [], partial: [], denied: [] }
    if (!status) return { connected: false, ...empty }
    return tracked(uid, status, async () => {
      const repositories = await chosenRepositories(uid)
      if (repositories.length === 0) return { connected: true, ...empty }
      const token = await githubToken(uid, status)
      const reads = await Promise.all(
        repositories.map(async (name) => ({
          name,
          read: await githubPages((page) => githubItemsPath(name, page), token, GITHUB_ITEM_PAGES),
        })),
      )
      const items: GitHubItem[] = reads.flatMap(({ name, read }) =>
        read ? parseGitHubItems(name, read.entries) : [],
      )
      return {
        connected: true,
        repositories,
        items: items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        partial: reads.filter(({ read }) => read?.truncated).map(({ name }) => name),
        denied: reads.filter(({ read }) => !read).map(({ name }) => name),
      }
    })
  }

  // ---------- Gmail: leitura na hora e rascunhos, sem envio (ADR-147) ----------

  function gmailConfig(): IntegrationConfig['gmail'] {
    const config = deps.config().gmail
    requireSet([config.clientId, config.clientSecret])
    if (!deps.cipher.isKey(config.credentialKey)) {
      throw new IntegrationError('integration.not_configured')
    }
    return config
  }

  const gmailContext = (uid: string, connectedAt: string) => `${uid}|gmail|${connectedAt}`

  interface GmailTokens {
    accessToken: string
    refreshToken: string
  }

  function sealGmail(uid: string, connectedAt: string, tokens: GmailTokens): string {
    return deps.cipher.seal(
      JSON.stringify(tokens),
      gmailConfig().credentialKey,
      gmailContext(uid, connectedAt),
    )
  }

  async function openGmail(
    uid: string,
    status: IntegrationStatus,
  ): Promise<(GmailTokens & { expiresAt: string }) | null> {
    const key = gmailConfig().credentialKey
    const secret = (await deps.store.getSecret(uid, 'gmail')) ?? {}
    const context = gmailContext(uid, status.connectedAt)
    const opened = deps.cipher.open(secret['credential'] ?? '', key, context)
    if (!opened) return null
    return { ...(JSON.parse(opened) as GmailTokens), expiresAt: secret['expiresAt'] ?? '' }
  }

  async function completeGmail(
    uid: string,
    input: { code: string; state: string },
    now: Date,
  ): Promise<IntegrationStatus> {
    const pending = await takeValid(`gmail_${input.state}`, uid, 'gmail', now)
    const body = await sendJson(
      googleTokenRequest({
        ...gmailConfig(),
        code: input.code,
        redirectUri: pending.data['redirectUri'] ?? '',
      }),
    )
    const accessToken = stringField(body, 'access_token')
    const refreshToken = stringField(body, 'refresh_token')
    if (!accessToken || !refreshToken) throw new IntegrationError('integration.exchange_failed')
    const scopes = scopesFrom(body['scope'], [])
    let account: string | null
    try {
      // No Google, a pessoa pode desmarcar cada permissão. Sem a de rascunhos, a leitura funciona.
      if (!scopes.includes(GMAIL_READ_SCOPE)) {
        throw new IntegrationError(
          'integration.scope_missing',
          'A permissão para ler os e-mails não foi marcada no Google. Conecte de novo e marque-a.',
        )
      }
      account = parseGmailAccount(await gmailGet('/profile', accessToken))
      if (!account) throw gmailError.unavailable()
    } catch (error) {
      // Não deixa para trás um acesso que o LifeOS não vai usar.
      await revokeGoogle(uid, refreshToken)
      throw error
    }
    const connectedAt = now.toISOString()
    return save(
      uid,
      {
        provider: 'gmail',
        connected: true,
        connectedAt,
        account,
        scopes,
        issue: null,
        lastSuccessAt: null,
        lastError: null,
      },
      {
        credential: sealGmail(uid, connectedAt, { accessToken, refreshToken }),
        expiresAt: expiresAt(now, body),
      },
    )
  }

  async function gmailToken(uid: string, status: IntegrationStatus): Promise<string> {
    if (status.issue === 'reauth') throw gmailError.reauth()
    const tokens = await openGmail(uid, status)
    if (!tokens) {
      await deps.store.updateConnection(uid, status, { issue: 'reauth' })
      throw gmailError.reauth()
    }
    const { refreshToken } = tokens
    if (Date.parse(tokens.expiresAt) - REFRESH_MARGIN_MS > deps.now().getTime()) {
      return tokens.accessToken
    }
    const renewed = await renewGoogle(uid, status, { ...gmailConfig(), refreshToken }, gmailError)
    const { accessToken } = renewed
    await deps.store.updateConnection(
      uid,
      status,
      {},
      {
        credential: sealGmail(uid, status.connectedAt, { accessToken, refreshToken }),
        expiresAt: renewed.expiresAt,
      },
    )
    return accessToken
  }

  /** Nulo quando o Gmail não encontra o que foi pedido. */
  async function gmailSend({ url, ...init }: HttpRequest): Promise<unknown> {
    const response = await googleFetch(url, init, gmailError)
    if (response.status === 401) throw gmailError.reauth()
    if (response.status === 404) return null
    if (isGoogleRateLimit(response.status, response.body)) throw gmailError.limited()
    if (!response.ok) throw gmailError.unavailable()
    return googleJson(response.body, gmailError)
  }

  const gmailGet = (path: string, token: string) => gmailSend(gmailRead(path, token))

  async function gmailConnection(uid: string): Promise<IntegrationStatus> {
    const status = await deps.store.getConnection(uid, 'gmail')
    if (!status) {
      throw new IntegrationError(
        'integration.not_connected',
        'Conecte o Gmail em Configurações para continuar.',
      )
    }
    return status
  }

  /** Uma página de mensagens. O Gmail lista só os identificadores: o resumo vem de cada mensagem. */
  async function gmailMessages(uid: string, input: GmailMessagesInput): Promise<GmailMessages> {
    const status = await deps.store.getConnection(uid, 'gmail')
    if (!status) return { connected: false, canDraft: false, messages: [], nextPageToken: null }
    return tracked(uid, status, async () => {
      const token = await gmailToken(uid, status)
      const list = parseGmailList(await gmailGet(gmailListPath(input), token))
      if (!list) throw gmailError.unavailable()
      const read = await Promise.all(list.ids.map((id) => gmailGet(gmailSummaryPath(id), token)))
      return {
        connected: true,
        canDraft: status.scopes.includes(GMAIL_DRAFT_SCOPE),
        // Apagada entre as duas leituras, ou fora do formato: fica de fora, sem derrubar a lista.
        messages: read.flatMap((body) => parseGmailSummary(body) ?? []),
        nextPageToken: list.nextPageToken,
      }
    })
  }

  /** Nula quando a mensagem não existe mais. */
  async function gmailMessage(uid: string, id: string): Promise<GmailMessage | null> {
    const status = await gmailConnection(uid)
    return tracked(uid, status, async () => {
      const body = await gmailGet(gmailMessagePath(id), await gmailToken(uid, status))
      if (body === null) return null
      const message = parseGmailMessage(body)
      if (!message) throw gmailError.unavailable()
      return message
    })
  }

  /** Só cria o rascunho: a pessoa revisa e envia no Gmail. */
  async function createGmailDraft(uid: string, draft: GmailDraftInput): Promise<void> {
    const status = await gmailConnection(uid)
    if (!status.scopes.includes(GMAIL_DRAFT_SCOPE)) {
      throw new IntegrationError(
        'integration.scope_missing',
        'A permissão para criar rascunhos não foi marcada no Google. Conecte de novo e marque-a.',
      )
    }
    await tracked(uid, status, async () => {
      const created = await gmailSend(gmailDraftRequest(draft, await gmailToken(uid, status)))
      if (created === null) throw gmailError.unavailable()
    })
  }

  /**
   * Remove o status, os tokens e os dados copiados. Google e GitHub são revogados também no serviço: a
   * API do Spotify não oferece essa chamada.
   */
  async function disconnect(uid: string, input: DisconnectIntegrationInput): Promise<void> {
    const { provider } = input
    if (provider === 'google-calendar' || provider === 'icloud') {
      if (provider === 'google-calendar') {
        const secret = await deps.store.getSecret(uid, provider)
        if (secret?.['refreshToken']) {
          await revokeGoogle(uid, secret['refreshToken'], provider)
        }
      }
      // Antes do status: se falhar, a conta continua conectada e dá para tentar de novo.
      await deps.store.clearEvents(uid, provider)
      await deps.store.deleteConnection(uid, provider)
      // Uma leitura em andamento pode ter gravado entre os dois passos. Agora ela não grava mais.
      await deps.store.clearEvents(uid, provider)
      return
    }
    if (provider === 'github') {
      const status = await deps.store.getConnection(uid, provider)
      // Com o token vencido o GitHub não revoga: `githubToken` renova antes.
      const token = status && (await githubToken(uid, status).catch(() => null))
      if (token) await revokeGitHub(token)
    }
    if (provider === 'gmail') {
      const status = await deps.store.getConnection(uid, provider)
      const tokens = status && (await openGmail(uid, status).catch(() => null))
      if (tokens) await revokeGoogle(uid, tokens.refreshToken, provider)
    }
    await deps.store.deleteConnection(uid, input.provider)
    if (input.provider === 'spotify') forget(uid)
  }

  return {
    start,
    complete,
    connectListenBrainz,
    listenBrainzRecent,
    spotifyPlayback,
    spotifyRecent,
    spotifyControl,
    discogsSearch,
    googleCalendarSync,
    connectICloud,
    icloudSync,
    githubRepositories,
    saveGitHubRepositories,
    githubOverview,
    gmailMessages,
    gmailMessage,
    createGmailDraft,
    disconnect,
  }
}

async function parseJsonObject(response: HttpResponseLike): Promise<Record<string, unknown>> {
  try {
    const parsed: unknown = JSON.parse(await response.text())
    if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>
  } catch {
    // Fora do formato: falha abaixo.
  }
  throw new IntegrationError('integration.exchange_failed')
}

function stringField(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}
