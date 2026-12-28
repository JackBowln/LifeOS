import { randomBytes } from 'node:crypto'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https'
import type { z } from 'zod'
import {
  CompleteIntegrationInputSchema,
  ConnectICloudInputSchema,
  ConnectListenBrainzInputSchema,
  DisconnectIntegrationInputSchema,
  DiscogsSearchInputSchema,
  GmailDraftInputSchema,
  GmailMessageInputSchema,
  GmailMessagesInputSchema,
  ListenBrainzRecentInputSchema,
  SaveGitHubRepositoriesInputSchema,
  SearchPlacesInputSchema,
  SpotifyControlInputSchema,
  SpotifyRecentInputSchema,
  StartIntegrationInputSchema,
  SyncICloudInputSchema,
  TravelTimeInputSchema,
} from '@lifeos/contracts'
import { REGION } from './callables'
import {
  DISCOGS_CONSUMER_KEY,
  DISCOGS_CONSUMER_SECRET,
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  GITHUB_CREDENTIAL_KEY,
  GMAIL_CLIENT_ID,
  GMAIL_CLIENT_SECRET,
  GMAIL_CREDENTIAL_KEY,
  GOOGLE_CALENDAR_CLIENT_ID,
  GOOGLE_CALENDAR_CLIENT_SECRET,
  ICLOUD_CREDENTIAL_KEY,
  OPENROUTESERVICE_API_KEY,
  SPOTIFY_CLIENT_ID,
  SPOTIFY_CLIENT_SECRET,
} from '../infrastructure/integrations'
import { createFirestoreIntegrationStore } from '../infrastructure/integration-store'
import {
  isCredentialKey,
  openCredential,
  sealCredential,
} from '../infrastructure/credential-cipher'
import { createOpenRouteService } from '../integrations/openrouteservice'
import { newOAuthNonce } from '../integrations/providers'
import {
  createIntegrationService,
  IntegrationError,
  type IntegrationConfig,
  type IntegrationErrorCode,
} from '../integrations/service'

/**
 * Origens do app aceitas como base das rotas de retorno. Qualquer outra recusa: sem isso, um
 * link poderia mandar o código de autorização para um site de terceiros.
 */
export const ALLOWED_APP_ORIGINS = [
  'http://127.0.0.1:5173',
  'https://life-os-c856a.web.app',
  'https://life-os-c856a.firebaseapp.com',
] as const

/** Segredos de Spotify e Discogs. Nenhum deploy destas funções sem eles criados no Secret Manager. */
const INTEGRATION_SECRETS = [
  SPOTIFY_CLIENT_ID,
  SPOTIFY_CLIENT_SECRET,
  DISCOGS_CONSUMER_KEY,
  DISCOGS_CONSUMER_SECRET,
]

const ERROR_MAP: Record<
  IntegrationErrorCode,
  | 'failed-precondition'
  | 'invalid-argument'
  | 'deadline-exceeded'
  | 'unavailable'
  | 'not-found'
  | 'resource-exhausted'
> = {
  'integration.not_configured': 'failed-precondition',
  'integration.invalid_origin': 'invalid-argument',
  'integration.invalid_state': 'failed-precondition',
  'integration.expired': 'deadline-exceeded',
  'integration.exchange_failed': 'unavailable',
  'integration.user_not_found': 'not-found',
  'integration.not_connected': 'failed-precondition',
  'integration.scope_missing': 'failed-precondition',
  'integration.invalid_credentials': 'failed-precondition',
  'integration.reauth': 'failed-precondition',
  'integration.rate_limited': 'resource-exhausted',
  'integration.no_device': 'failed-precondition',
  'integration.premium_required': 'failed-precondition',
}

/** Lidos só quando usados: cada função recebe apenas os segredos do serviço dela. */
function config(): IntegrationConfig {
  return {
    get spotify() {
      return { clientId: SPOTIFY_CLIENT_ID.value(), clientSecret: SPOTIFY_CLIENT_SECRET.value() }
    },
    get discogs() {
      return {
        consumerKey: DISCOGS_CONSUMER_KEY.value(),
        consumerSecret: DISCOGS_CONSUMER_SECRET.value(),
      }
    },
    get google() {
      return {
        clientId: GOOGLE_CALENDAR_CLIENT_ID.value(),
        clientSecret: GOOGLE_CALENDAR_CLIENT_SECRET.value(),
      }
    },
    get icloud() {
      return { credentialKey: ICLOUD_CREDENTIAL_KEY.value() }
    },
    get github() {
      return {
        clientId: GITHUB_CLIENT_ID.value(),
        clientSecret: GITHUB_CLIENT_SECRET.value(),
        credentialKey: GITHUB_CREDENTIAL_KEY.value(),
      }
    },
    get gmail() {
      return {
        clientId: GMAIL_CLIENT_ID.value(),
        clientSecret: GMAIL_CLIENT_SECRET.value(),
        credentialKey: GMAIL_CREDENTIAL_KEY.value(),
      }
    },
  }
}

let cached: ReturnType<typeof createIntegrationService> | undefined

/** Um serviço por instância: ele guarda na memória as fotos de artista já buscadas (ADR-090). */
function service() {
  cached ??= createIntegrationService({
    store: createFirestoreIntegrationStore(getFirestore()),
    fetch: (url, init) => fetch(url, init),
    now: () => new Date(),
    randomId: () => randomBytes(24).toString('base64url'),
    nonce: newOAuthNonce,
    allowedOrigins: ALLOWED_APP_ORIGINS,
    config,
    cipher: { isKey: isCredentialKey, seal: sealCredential, open: openCredential },
  })
  return cached
}

function requireUid(request: CallableRequest<unknown>): string {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Entre na sua conta para continuar.')
  }
  return request.auth.uid
}

function parseInput<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) throw new HttpsError('invalid-argument', 'Dados inválidos.')
  return result.data
}

/** Converte erros de integração em erros do Functions. Logs só com nome da operação e código. */
async function run<T>(operation: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof HttpsError) throw error
    if (error instanceof IntegrationError) {
      throw new HttpsError(ERROR_MAP[error.code], error.message, { code: error.code })
    }
    logger.error('integrations.internal_error', {
      operation,
      errorName: error instanceof Error ? error.name : 'unknown',
    })
    throw new HttpsError('internal', 'Não foi possível concluir agora. Tente novamente.')
  }
}

const options = { region: REGION, secrets: INTEGRATION_SECRETS } as const

function start(request: CallableRequest<unknown>) {
  const uid = requireUid(request)
  const input = parseInput(StartIntegrationInputSchema, request.data)
  return run('startIntegrationAuth', () => service().start(uid, input))
}

function complete(request: CallableRequest<unknown>) {
  const uid = requireUid(request)
  const input = parseInput(CompleteIntegrationInputSchema, request.data)
  return run('completeIntegrationAuth', () => service().complete(uid, input))
}

export const startIntegrationAuth = onCall(options, start)
export const completeIntegrationAuth = onCall(options, complete)

/**
 * Google Calendar (ADR-142). Funções próprias porque um segredo que ainda não existe impede publicar
 * toda função que o lista: juntas, a falta destes travaria Spotify e Discogs.
 */
const googleOptions = {
  region: REGION,
  secrets: [GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET],
}

export const startGoogleCalendarAuth = onCall(googleOptions, start)
export const completeGoogleCalendarAuth = onCall(googleOptions, complete)

export const syncGoogleCalendar = onCall(googleOptions, (request) => {
  const uid = requireUid(request)
  return run('syncGoogleCalendar', () => service().googleCalendarSync(uid))
})

/** iCloud (ADR-143). Funções próprias pelo mesmo motivo das do Google: o segredo é só delas. */
const icloudOptions = { region: REGION, secrets: [ICLOUD_CREDENTIAL_KEY] }

export const connectICloud = onCall(icloudOptions, (request) => {
  const uid = requireUid(request)
  const input = parseInput(ConnectICloudInputSchema, request.data)
  return run('connectICloud', () => service().connectICloud(uid, input))
})

export const syncICloudCalendar = onCall(icloudOptions, (request) => {
  const uid = requireUid(request)
  const { timeZone } = parseInput(SyncICloudInputSchema, request.data)
  return run('syncICloudCalendar', () => service().icloudSync(uid, timeZone))
})

/**
 * ListenBrainz (ADR-050): sem segredo, então não entra na lista de segredos. Só usa o nome de
 * usuário público; por isso não precisa de chave nem de configuração.
 */
const publicOptions = { region: REGION } as const

export const connectListenBrainz = onCall(publicOptions, (request) => {
  const uid = requireUid(request)
  const input = parseInput(ConnectListenBrainzInputSchema, request.data)
  return run('connectListenBrainz', () => service().connectListenBrainz(uid, input))
})

export const listenBrainzRecent = onCall(publicOptions, (request) => {
  const uid = requireUid(request)
  const input = parseInput(ListenBrainzRecentInputSchema, request.data ?? {})
  return run('listenBrainzRecent', () => service().listenBrainzRecent(uid, input))
})

/** Estado e controles do Spotify (seção 3). Os tokens ficam no backend; a resposta traz só o estado. */
export const spotifyPlayback = onCall(options, (request) => {
  const uid = requireUid(request)
  return run('spotifyPlayback', () => service().spotifyPlayback(uid))
})

export const spotifyRecent = onCall(options, (request) => {
  const uid = requireUid(request)
  const input = parseInput(SpotifyRecentInputSchema, request.data ?? {})
  return run('spotifyRecent', () => service().spotifyRecent(uid, input))
})

export const spotifyControl = onCall(options, (request) => {
  const uid = requireUid(request)
  const input = parseInput(SpotifyControlInputSchema, request.data)
  return run('spotifyControl', () => service().spotifyControl(uid, input))
})

/** Discos por código de barras no Discogs (ADR-114). O token da conta fica no backend. */
export const discogsSearch = onCall(options, (request) => {
  const uid = requireUid(request)
  const input = parseInput(DiscogsSearchInputSchema, request.data)
  return run('discogsSearch', () => service().discogsSearch(uid, input.barcode))
})

/** GitHub (ADR-146). Funções próprias: os segredos são só delas. */
const githubOptions = {
  region: REGION,
  secrets: [GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_CREDENTIAL_KEY],
}

export const startGitHubAuth = onCall(githubOptions, start)
export const completeGitHubAuth = onCall(githubOptions, complete)

export const githubRepositories = onCall(githubOptions, (request) => {
  const uid = requireUid(request)
  return run('githubRepositories', () => service().githubRepositories(uid))
})

export const saveGitHubRepositories = onCall(publicOptions, (request) => {
  const uid = requireUid(request)
  const { repositories } = parseInput(SaveGitHubRepositoriesInputSchema, request.data)
  return run('saveGitHubRepositories', () => service().saveGitHubRepositories(uid, repositories))
})

export const githubOverview = onCall(githubOptions, (request) => {
  const uid = requireUid(request)
  return run('githubOverview', () => service().githubOverview(uid))
})

/** Separada da desconexão comum porque revogar no GitHub exige o segredo do aplicativo. */
export const disconnectGitHub = onCall(githubOptions, (request) => {
  const uid = requireUid(request)
  return run('disconnectGitHub', () => service().disconnect(uid, { provider: 'github' }))
})

/** Gmail (ADR-147). Funções próprias: os segredos são só delas. Nenhuma envia e-mail. */
const gmailOptions = {
  region: REGION,
  secrets: [GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_CREDENTIAL_KEY],
}

export const startGmailAuth = onCall(gmailOptions, start)
export const completeGmailAuth = onCall(gmailOptions, complete)

export const gmailMessages = onCall(gmailOptions, (request) => {
  const uid = requireUid(request)
  const input = parseInput(GmailMessagesInputSchema, request.data ?? {})
  return run('gmailMessages', () => service().gmailMessages(uid, input))
})

export const gmailMessage = onCall(gmailOptions, (request) => {
  const uid = requireUid(request)
  const { id } = parseInput(GmailMessageInputSchema, request.data)
  return run('gmailMessage', async () => ({ message: await service().gmailMessage(uid, id) }))
})

export const createGmailDraft = onCall(gmailOptions, (request) => {
  const uid = requireUid(request)
  const draft = parseInput(GmailDraftInputSchema, request.data)
  return run('createGmailDraft', () => service().createGmailDraft(uid, draft))
})

/** Separada da desconexão comum porque o token a revogar está cifrado com a chave do Gmail. */
export const disconnectGmail = onCall(gmailOptions, (request) => {
  const uid = requireUid(request)
  return run('disconnectGmail', () => service().disconnect(uid, { provider: 'gmail' }))
})

/** Endereços e tempo de deslocamento (ADR-144). Funções próprias: o segredo é só delas. */
const mapsOptions = { region: REGION, secrets: [OPENROUTESERVICE_API_KEY] }
const maps = createOpenRouteService({
  fetch: (url, init) => fetch(url, init),
  key: () => OPENROUTESERVICE_API_KEY.value(),
})

export const searchPlaces = onCall(mapsOptions, (request) => {
  requireUid(request)
  const { text } = parseInput(SearchPlacesInputSchema, request.data)
  return run('searchPlaces', async () => ({ matches: await maps.searchPlaces(text) }))
})

export const travelTime = onCall(mapsOptions, (request) => {
  requireUid(request)
  const input = parseInput(TravelTimeInputSchema, request.data)
  return run('travelTime', async () => ({ route: await maps.travelTime(input) }))
})

/** Desconectar não usa segredo: apaga o que está guardado e, no Google, revoga com o próprio token. */
export const disconnectIntegration = onCall(publicOptions, (request) => {
  const uid = requireUid(request)
  const input = parseInput(DisconnectIntegrationInputSchema, request.data)
  return run('disconnectIntegration', () => service().disconnect(uid, input))
})
