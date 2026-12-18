import { z } from 'zod'
import { UtcInstantSchema } from './primitives'

/**
 * Conexões OAuth com serviços externos (ADR-047). O cliente só inicia a conexão e entrega os
 * parâmetros de retorno. Tokens nunca voltam ao navegador: ficam no backend, em documentos que o
 * cliente não lê. O cliente vê só o status em users/{uid}/integrations/{provider}.
 */

export const INTEGRATION_PROVIDERS = ['spotify', 'lastfm', 'discogs'] as const
export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number]

/** Caminho da rota de retorno no app. Usado pelo cliente e cadastrado nos painéis dos serviços. */
export function integrationCallbackPath(provider: IntegrationProvider): string {
  return `/integracoes/${provider}/callback`
}

export const StartIntegrationInputSchema = z.object({
  provider: z.enum(INTEGRATION_PROVIDERS),
  /** Origem do app (esquema, host e porta). O servidor só aceita origens da própria lista. */
  origin: z
    .string()
    .max(200)
    .regex(/^https?:\/\/[^/?#\s]+$/, 'Informe só a origem do app, sem caminho'),
})
export type StartIntegrationInput = z.infer<typeof StartIntegrationInputSchema>

export const CompleteIntegrationInputSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('spotify'),
    code: z.string().min(1).max(1024),
    state: z.string().min(1).max(256),
  }),
  z.object({
    provider: z.literal('lastfm'),
    token: z.string().min(1).max(256),
  }),
  z.object({
    provider: z.literal('discogs'),
    oauthToken: z.string().min(1).max(256),
    oauthVerifier: z.string().min(1).max(256),
  }),
])
export type CompleteIntegrationInput = z.infer<typeof CompleteIntegrationInputSchema>

/**
 * Histórico de escuta pelo ListenBrainz (ADR-050). Sem OAuth e sem segredo: a leitura usa só o nome
 * de usuário público. Não entra em INTEGRATION_PROVIDERS, porque esse é o fluxo OAuth.
 */
export const LISTENBRAINZ_USERNAME_MAX = 64

export const ConnectListenBrainzInputSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Informe o usuário do ListenBrainz')
    .max(LISTENBRAINZ_USERNAME_MAX, `Use até ${LISTENBRAINZ_USERNAME_MAX} caracteres`)
    .regex(/^[A-Za-z0-9_.-]+$/, 'Use só letras, números, ponto, hífen ou sublinhado'),
})
export type ConnectListenBrainzInput = z.infer<typeof ConnectListenBrainzInputSchema>

export const ListenBrainzListenSchema = z.object({
  listenedAt: z.number().int(),
  artist: z.string().min(1).max(300),
  track: z.string().min(1).max(300),
  release: z.string().max(300).nullable(),
})
export type ListenBrainzListen = z.infer<typeof ListenBrainzListenSchema>

/** Escutas por página: limite da API pública para uma chamada. */
export const LISTENBRAINZ_PAGE_MAX = 50

/**
 * Pedido de uma página do histórico. `before` é o instante (Unix, em segundos) da escuta mais antiga
 * já mostrada; sem ele, vêm as mais recentes.
 */
export const ListenBrainzRecentInputSchema = z.object({
  count: z.number().int().min(1).max(LISTENBRAINZ_PAGE_MAX).default(10),
  before: z.number().int().positive().optional(),
})
export type ListenBrainzRecentInput = z.input<typeof ListenBrainzRecentInputSchema>

export const ListenBrainzRecentSchema = z.object({
  /** Usuário conectado, ou nulo quando a conta ainda não foi conectada. */
  username: z.string().max(LISTENBRAINZ_USERNAME_MAX).nullable(),
  listens: z.array(ListenBrainzListenSchema).max(LISTENBRAINZ_PAGE_MAX),
})
export type ListenBrainzRecent = z.infer<typeof ListenBrainzRecentSchema>

/** Status público da conexão, lido pelo cliente. Sem tokens e sem segredos. */
export const IntegrationStatusSchema = z.object({
  provider: z.enum([...INTEGRATION_PROVIDERS, 'listenbrainz']),
  connected: z.literal(true),
  connectedAt: UtcInstantSchema,
  /** Nome da conta no serviço, quando o serviço informa. Nulo quando não informa. */
  account: z.string().max(120).nullable(),
})
export type IntegrationStatus = z.infer<typeof IntegrationStatusSchema>
