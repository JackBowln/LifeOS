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

/** Status público da conexão, lido pelo cliente. Sem tokens e sem segredos. */
export const IntegrationStatusSchema = z.object({
  provider: z.enum(INTEGRATION_PROVIDERS),
  connected: z.literal(true),
  connectedAt: UtcInstantSchema,
  /** Nome da conta no serviço, quando o serviço informa. Nulo quando não informa. */
  account: z.string().max(120).nullable(),
})
export type IntegrationStatus = z.infer<typeof IntegrationStatusSchema>
