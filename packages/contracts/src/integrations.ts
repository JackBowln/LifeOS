import { z } from 'zod'
import { isValidBarcode, normalizeBarcode } from './barcode'
import { UtcInstantSchema } from './primitives'

/**
 * Conexões OAuth com serviços externos (ADR-047). O cliente só inicia a conexão e entrega os
 * parâmetros de retorno. Tokens nunca voltam ao navegador: ficam no backend, em documentos que o
 * cliente não lê. O cliente vê só o status em users/{uid}/integrations/{provider}.
 */

export const INTEGRATION_PROVIDERS = [
  'spotify',
  'discogs',
  'google-calendar',
  'github',
  'gmail',
] as const
export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number]

/** Caminho da rota de retorno no app. Usado pelo cliente e cadastrado nos painéis dos serviços. */
export function integrationCallbackPath(provider: IntegrationProvider): string {
  return `/integracoes/${provider}/callback`
}

export const StartIntegrationInputSchema = z.object({
  provider: z.enum(INTEGRATION_PROVIDERS),
  /** Spotify: leitura (padrão) ou controle de reprodução, pedido à parte (seção 3). */
  access: z.enum(['read', 'control']).default('read'),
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
    provider: z.literal('google-calendar'),
    code: z.string().min(1).max(1024),
    state: z.string().min(1).max(256),
  }),
  z.object({
    provider: z.literal('github'),
    code: z.string().min(1).max(1024),
    state: z.string().min(1).max(256),
  }),
  z.object({
    provider: z.literal('gmail'),
    code: z.string().min(1).max(1024),
    state: z.string().min(1).max(256),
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
  /** Capa no Cover Art Archive. Nula quando o ListenBrainz não reconhece o lançamento (ADR-090). */
  coverUrl: z.string().url().max(500).nullable().default(null),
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

/** O que impediu a última leitura. Só falhas da conexão: sem Premium ou sem aparelho não entram. */
export const INTEGRATION_FAILURES = [
  'unavailable',
  'rate_limited',
  'user_not_found',
  'reauth',
] as const
export type IntegrationFailure = (typeof INTEGRATION_FAILURES)[number]

/** Status público da conexão, lido pelo cliente. Sem tokens e sem segredos. */
export const IntegrationStatusSchema = z.object({
  provider: z.enum([...INTEGRATION_PROVIDERS, 'listenbrainz', 'icloud']),
  connected: z.literal(true),
  connectedAt: UtcInstantSchema,
  /** Nome da conta no serviço, quando o serviço informa. Nulo quando não informa. */
  account: z.string().max(120).nullable(),
  /** Permissões que o serviço confirmou para este token. Vazio em conexões anteriores aos escopos. */
  scopes: z.array(z.string().max(100)).max(20).default([]),
  /** 'reauth': o serviço recusou a renovação; a pessoa precisa conectar de novo. */
  issue: z.enum(['reauth']).nullable().default(null),
  /** Última leitura que deu certo. Regravada no máximo a cada 5 minutos (ADR-088). */
  lastSuccessAt: UtcInstantSchema.nullable().default(null),
  /** Falha da leitura mais recente. Código desconhecido vira nulo, sem esconder a conexão. */
  lastError: z
    .object({ code: z.enum(INTEGRATION_FAILURES), at: UtcInstantSchema })
    .nullable()
    .default(null)
    .catch(null),
})
export type IntegrationStatus = z.infer<typeof IntegrationStatusSchema>

/** Desconecta: apaga o status, os tokens e os dados copiados. Google e GitHub são revogados também no serviço. */
export const DisconnectIntegrationInputSchema = z.object({
  provider: z.enum([...INTEGRATION_PROVIDERS, 'listenbrainz', 'icloud']),
})
export type DisconnectIntegrationInput = z.infer<typeof DisconnectIntegrationInputSchema>

// ---------- Spotify: reprodução atual e recentes (seção 3) ----------

/** Leitura não exige Premium. Controle exige Premium e é pedido à parte. */
export const SPOTIFY_READ_SCOPES = [
  'user-read-currently-playing',
  'user-read-recently-played',
] as const
export const SPOTIFY_CONTROL_SCOPE = 'user-modify-playback-state'

export const SPOTIFY_ACTIONS = ['play', 'pause', 'next', 'previous'] as const

export type SpotifyAction = (typeof SPOTIFY_ACTIONS)[number]

export const SpotifyTrackIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9]{22}$/, 'Link de faixa do Spotify inválido')

export const SpotifyControlInputSchema = z
  .object({
    action: z.enum(SPOTIFY_ACTIONS),
    /** Toca esta faixa em vez de retomar a atual (ADR-092). */
    trackId: SpotifyTrackIdSchema.optional(),
  })
  .refine((input) => input.trackId === undefined || input.action === 'play', {
    path: ['trackId'],
    message: 'A faixa só vale para reproduzir',
  })
export type SpotifyControlInput = z.infer<typeof SpotifyControlInputSchema>

/** Artista principal da faixa. A foto só vem na reprodução atual (ADR-090). */
export const SpotifyArtistSchema = z.object({
  name: z.string().max(300),
  url: z.string().url().max(500),
  imageUrl: z.string().url().max(500).nullable(),
})

export const SpotifyTrackSchema = z.object({
  name: z.string().max(300),
  artist: z.string().max(300),
  album: z.string().max(300).nullable(),
  /** Capa do álbum, de tamanho próximo a 300 px. Nula quando o Spotify não envia. */
  imageUrl: z.string().url().max(500).nullable(),
  mainArtist: SpotifyArtistSchema.nullable().default(null),
  /** Link para abrir no Spotify. */
  url: z.string().url().max(500).nullable(),
  durationMs: z.number().int().nonnegative(),
  progressMs: z.number().int().nonnegative().nullable(),
})
export type SpotifyTrack = z.infer<typeof SpotifyTrackSchema>

/** Faixas recentes, mais novas primeiro. Até 20 por chamada (limite do Spotify é 50). */
export const SPOTIFY_RECENT_MAX = 20
export const SpotifyRecentInputSchema = z.object({
  count: z.number().int().min(1).max(SPOTIFY_RECENT_MAX).default(10),
})
export type SpotifyRecentInput = z.input<typeof SpotifyRecentInputSchema>

export const SpotifyRecentSchema = z.object({
  connected: z.boolean(),
  items: z
    .array(z.object({ playedAt: UtcInstantSchema, track: SpotifyTrackSchema }))
    .max(SPOTIFY_RECENT_MAX),
  issue: z.enum(['scope', 'reauth']).nullable(),
})
export type SpotifyRecent = z.infer<typeof SpotifyRecentSchema>

/**
 * Estado mostrado ao usuário. 'playing' e 'paused' vêm da reprodução atual; 'last' é só histórico
 * (a última faixa tocada) e nunca é apresentado como reprodução ao vivo.
 */
export const SpotifyPlaybackSchema = z.object({
  connected: z.boolean(),
  state: z.enum(['playing', 'paused', 'last', 'none']),
  track: SpotifyTrackSchema.nullable(),
  /** Quando a faixa de 'last' foi ouvida. Nulo nos outros estados. */
  playedAt: UtcInstantSchema.nullable(),
  fetchedAt: UtcInstantSchema,
  /** Verdadeiro quando a conta já concedeu o escopo de controle. */
  canControl: z.boolean(),
  /** 'scope': falta permissão de leitura ou de controle. 'reauth': a conexão precisa ser refeita. */
  issue: z.enum(['scope', 'reauth']).nullable(),
})
export type SpotifyPlayback = z.infer<typeof SpotifyPlaybackSchema>

// ---------- Discogs: metadados de discos para coleções (ADR-114) ----------

export const DISCOGS_RESULTS_MAX = 10

export const DiscogsSearchInputSchema = z.object({
  barcode: z
    .string()
    .max(40)
    .transform(normalizeBarcode)
    .refine(isValidBarcode, 'Use um código EAN-8, UPC-A ou EAN-13 válido'),
})
export type DiscogsSearchInput = z.input<typeof DiscogsSearchInputSchema>

/** Um lançamento do Discogs. Um mesmo código pode ter várias prensagens. */
export const DiscogsReleaseSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(200),
  /** Nulo quando o Discogs não separa artista e título. */
  artist: z.string().max(300).nullable(),
  year: z.number().int().nullable(),
  label: z.string().max(300).nullable(),
  catalogNumber: z.string().max(200).nullable(),
  country: z.string().max(100).nullable(),
  formats: z.array(z.string().max(100)).max(20),
  genres: z.array(z.string().max(100)).max(20),
  styles: z.array(z.string().max(100)).max(20),
})
export type DiscogsRelease = z.infer<typeof DiscogsReleaseSchema>

export const DiscogsSearchSchema = z.object({
  releases: z.array(DiscogsReleaseSchema).max(DISCOGS_RESULTS_MAX),
})
export type DiscogsSearch = z.infer<typeof DiscogsSearchSchema>
