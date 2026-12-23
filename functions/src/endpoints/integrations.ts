import { randomBytes } from 'node:crypto'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https'
import type { z } from 'zod'
import {
  CompleteIntegrationInputSchema,
  ConnectListenBrainzInputSchema,
  DisconnectIntegrationInputSchema,
  DiscogsSearchInputSchema,
  ListenBrainzRecentInputSchema,
  SpotifyControlInputSchema,
  SpotifyRecentInputSchema,
  StartIntegrationInputSchema,
} from '@lifeos/contracts'
import { REGION } from './callables'
import {
  DISCOGS_CONSUMER_KEY,
  DISCOGS_CONSUMER_SECRET,
  SPOTIFY_CLIENT_ID,
  SPOTIFY_CLIENT_SECRET,
} from '../infrastructure/integrations'
import { createFirestoreIntegrationStore } from '../infrastructure/integration-store'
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

/** Todos os segredos de integração. Nenhum deploy destas funções sem eles criados no Secret Manager. */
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
  'integration.reauth': 'failed-precondition',
  'integration.rate_limited': 'resource-exhausted',
  'integration.no_device': 'failed-precondition',
  'integration.premium_required': 'failed-precondition',
}

function config(): IntegrationConfig {
  return {
    spotify: { clientId: SPOTIFY_CLIENT_ID.value(), clientSecret: SPOTIFY_CLIENT_SECRET.value() },
    discogs: {
      consumerKey: DISCOGS_CONSUMER_KEY.value(),
      consumerSecret: DISCOGS_CONSUMER_SECRET.value(),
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

export const startIntegrationAuth = onCall(options, (request) => {
  const uid = requireUid(request)
  const input = parseInput(StartIntegrationInputSchema, request.data)
  return run('startIntegrationAuth', () => service().start(uid, input))
})

export const completeIntegrationAuth = onCall(options, (request) => {
  const uid = requireUid(request)
  const input = parseInput(CompleteIntegrationInputSchema, request.data)
  return run('completeIntegrationAuth', () => service().complete(uid, input))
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

/** Desconectar não usa segredo: só apaga o status e os tokens guardados. */
export const disconnectIntegration = onCall(publicOptions, (request) => {
  const uid = requireUid(request)
  const input = parseInput(DisconnectIntegrationInputSchema, request.data)
  return run('disconnectIntegration', () => service().disconnect(uid, input))
})
