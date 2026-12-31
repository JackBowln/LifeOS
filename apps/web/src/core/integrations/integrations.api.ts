import { httpsCallable } from 'firebase/functions'
import { doc, getDoc, onSnapshot, type Unsubscribe } from 'firebase/firestore'
import { FirebaseError } from 'firebase/app'
import {
  DiscogsSearchSchema,
  GitHubOverviewSchema,
  GitHubRepositoriesSchema,
  GmailMessageResultSchema,
  GmailMessagesSchema,
  IntegrationStatusSchema,
  ListenBrainzRecentSchema,
  SearchPlacesSchema,
  SongChordsSchema,
  SpotifyPlaybackSchema,
  SpotifyRecentSchema,
  TravelTimeSchema,
  type SpotifyRecent,
  type CompleteIntegrationInput,
  type ConnectICloudInput,
  type ConnectListenBrainzInput,
  type DisconnectIntegrationInput,
  type DiscogsRelease,
  type DiscogsSearchInput,
  type GitHubOverview,
  type GitHubRepositories,
  type GmailDraftInput,
  type GmailMessage,
  type GmailMessages,
  type GmailMessagesInput,
  type IntegrationProvider,
  type IntegrationStatus,
  type ListenBrainzRecent,
  type ListenBrainzRecentInput,
  type PlaceMatch,
  type SongChords,
  type SongChordsInput,
  type SpotifyAction,
  type SpotifyControlInput,
  type SpotifyPlayback,
  type TravelRoute,
  type TravelTimeInput,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'
import { functionMessage } from '@/core/firebase/function-error'

/** Erro exibível: mensagem já segura em PT-BR, sem tokens nem códigos. */
export class IntegrationApiError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'IntegrationApiError'
  }
}

const GENERIC = 'Não foi possível concluir agora. Tente novamente.'

function messageFor(error: unknown): string {
  if (error instanceof FirebaseError) {
    // Com detalhes, a função respondeu: quem falhou foi o serviço externo, e a mensagem dela diz isso.
    const answered = (error as { details?: unknown }).details !== undefined
    if (
      !answered &&
      (error.code === 'functions/unavailable' || error.code === 'functions/deadline-exceeded')
    ) {
      return 'Sem conexão. Verifique a internet e tente de novo.'
    }
    if (error.code === 'functions/unauthenticated') return 'Sua sessão expirou. Entre novamente.'
    if (error.code === 'functions/internal') return GENERIC
    if (error.message) return functionMessage(error)
  }
  return GENERIC
}

async function call<I, O>(name: string, input: I): Promise<O> {
  const { functions } = getFirebase()
  try {
    const result = await httpsCallable<I, O>(functions, name)(input)
    return result.data
  } catch (error) {
    throw new IntegrationApiError(messageFor(error))
  }
}

/** Serviços com segredo próprio têm funções próprias: a falta de um não impede publicar os outros. */
const START: Partial<Record<IntegrationProvider, string>> = {
  'google-calendar': 'startGoogleCalendarAuth',
  github: 'startGitHubAuth',
  gmail: 'startGmailAuth',
}
const COMPLETE: Partial<Record<IntegrationProvider, string>> = {
  'google-calendar': 'completeGoogleCalendarAuth',
  github: 'completeGitHubAuth',
  gmail: 'completeGmailAuth',
}
const DISCONNECT: Partial<Record<DisconnectIntegrationInput['provider'], string>> = {
  github: 'disconnectGitHub',
  gmail: 'disconnectGmail',
}

/**
 * Pede ao backend a URL de autorização do serviço. A origem atual vai junto: o backend só aceita
 * origens da própria lista, e a rota de retorno é montada a partir dela.
 */
export async function startIntegrationAuth(
  provider: IntegrationProvider,
  access: 'read' | 'control' = 'read',
): Promise<string> {
  const { url } = await call<
    { provider: IntegrationProvider; origin: string; access: 'read' | 'control' },
    { url: string }
  >(START[provider] ?? 'startIntegrationAuth', {
    provider,
    origin: window.location.origin,
    access,
  })
  if (!url.startsWith('https://')) throw new IntegrationApiError(GENERIC)
  return url
}

/** Conclui a conexão com os parâmetros que o serviço devolveu à rota de retorno. */
export async function completeIntegrationAuth(
  input: CompleteIntegrationInput,
): Promise<IntegrationStatus> {
  const data = await call<CompleteIntegrationInput, unknown>(
    COMPLETE[input.provider] ?? 'completeIntegrationAuth',
    input,
  )
  const parsed = IntegrationStatusSchema.safeParse(data)
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Conecta o ListenBrainz pelo nome de usuário público. Nenhum token é enviado nem guardado. */
export async function connectListenBrainz(
  input: ConnectListenBrainzInput,
): Promise<IntegrationStatus> {
  const data = await call<ConnectListenBrainzInput, unknown>('connectListenBrainz', input)
  const parsed = IntegrationStatusSchema.safeParse(data)
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Conecta o iCloud com a senha de app. O servidor confere na Apple e guarda a senha cifrada (ADR-143). */
export async function connectICloud(input: ConnectICloudInput): Promise<void> {
  await call<ConnectICloudInput, unknown>('connectICloud', input)
}

/**
 * Uma página de escutas da conta conectada: as mais recentes, ou as anteriores a `before`.
 * Sem conexão, o usuário vem nulo e a lista vazia.
 */
export async function listenBrainzRecent(
  input: ListenBrainzRecentInput = {},
): Promise<ListenBrainzRecent> {
  const data = await call<ListenBrainzRecentInput, unknown>('listenBrainzRecent', input)
  const parsed = ListenBrainzRecentSchema.safeParse(data)
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/**
 * Status público de uma conexão, lido direto do Firestore (a regra permite só a leitura do próprio
 * dono). Não chama o serviço externo, então pode ser usado em Configurações sem custo de cota.
 */
export async function readIntegrationStatus(
  provider: DisconnectIntegrationInput['provider'],
): Promise<IntegrationStatus | null> {
  const { db, auth } = getFirebase()
  const uid = auth.currentUser?.uid
  if (!uid) return null
  const snapshot = await getDoc(doc(db, 'users', uid, 'integrations', provider))
  if (!snapshot.exists()) return null
  const parsed = IntegrationStatusSchema.safeParse(snapshot.data())
  return parsed.success ? parsed.data : null
}

/** Acompanha o status de uma conexão. Falha de leitura vira "sem conexão": quem usa só deixa de mostrar. */
export function subscribeIntegrationStatus(
  uid: string,
  provider: DisconnectIntegrationInput['provider'],
  onStatus: (status: IntegrationStatus | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(getFirebase().db, 'users', uid, 'integrations', provider),
    (snapshot) => {
      const parsed = IntegrationStatusSchema.safeParse(snapshot.data())
      onStatus(parsed.success ? parsed.data : null)
    },
    () => onStatus(null),
  )
}

/** Pede ao backend que copie o que mudou no Google Calendar. Os eventos chegam pelo Firestore. */
export async function syncGoogleCalendar(): Promise<void> {
  await call<Record<string, never>, unknown>('syncGoogleCalendar', {})
}

/** O mesmo para o iCloud. O fuso vale para os eventos sem fuso próprio. */
export async function syncICloudCalendar(timeZone: string): Promise<void> {
  await call<{ timeZone: string }, unknown>('syncICloudCalendar', { timeZone })
}

/** Estado atual da reprodução no Spotify: tocando, pausada, última ouvida ou sem dados. */
export async function spotifyPlayback(): Promise<SpotifyPlayback> {
  const data = await call<Record<string, never>, unknown>('spotifyPlayback', {})
  const parsed = SpotifyPlaybackSchema.safeParse(data)
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Faixas recentes do Spotify, mais novas primeiro. Chamada sob demanda (abrir a tela e "Atualizar"). */
export async function spotifyRecent(count = 10): Promise<SpotifyRecent> {
  const data = await call<{ count: number }, unknown>('spotifyRecent', { count })
  const parsed = SpotifyRecentSchema.safeParse(data)
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Acordes da faixa na base privada. */
export async function songChords(trackId: string): Promise<SongChords> {
  const parsed = SongChordsSchema.safeParse(
    await call<SongChordsInput, unknown>('songChords', { trackId }),
  )
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Play, pausa, próxima ou anterior no dispositivo ativo. Devolve o estado confirmado depois do comando. */
export async function spotifyControl(
  action: SpotifyAction,
  trackId?: string,
): Promise<SpotifyPlayback> {
  const data = await call<SpotifyControlInput, unknown>('spotifyControl', {
    action,
    ...(trackId ? { trackId } : {}),
  })
  const parsed = SpotifyPlaybackSchema.safeParse(data)
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Lançamentos do Discogs com este código de barras. Só o código é enviado (ADR-114). */
export async function discogsSearch(barcode: string): Promise<DiscogsRelease[]> {
  const data = await call<DiscogsSearchInput, unknown>('discogsSearch', { barcode })
  const parsed = DiscogsSearchSchema.safeParse(data)
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data.releases
}

/** Endereços que combinam com o texto, pelo openrouteservice (ADR-144). Só o texto é enviado. */
export async function searchPlaces(text: string): Promise<PlaceMatch[]> {
  const parsed = SearchPlacesSchema.safeParse(await call('searchPlaces', { text }))
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data.matches
}

/** Tempo e distância entre dois pontos; nulo quando não há rota. Falha do serviço vira erro. */
export async function travelTime(input: TravelTimeInput): Promise<TravelRoute | null> {
  const parsed = TravelTimeSchema.safeParse(await call('travelTime', input))
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data.route
}

/** Issues e PRs abertos dos repositórios escolhidos (ADR-146). Lê o GitHub a cada chamada. */
export async function githubOverview(): Promise<GitHubOverview> {
  const parsed = GitHubOverviewSchema.safeParse(await call('githubOverview', {}))
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Repositórios que a conta conectada alcança, e os já escolhidos. */
export async function githubRepositories(): Promise<GitHubRepositories> {
  const parsed = GitHubRepositoriesSchema.safeParse(await call('githubRepositories', {}))
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Guarda só os nomes, na conexão. Nada muda no GitHub. */
export async function saveGitHubRepositories(repositories: string[]): Promise<void> {
  await call('saveGitHubRepositories', { repositories })
}

/** Uma página de e-mails do Gmail (ADR-147). Lê o serviço a cada chamada; nada é guardado. */
export async function gmailMessages(input: GmailMessagesInput): Promise<GmailMessages> {
  const parsed = GmailMessagesSchema.safeParse(await call('gmailMessages', input))
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data
}

/** Uma mensagem inteira; nula quando não está mais no Gmail. */
export async function gmailMessage(id: string): Promise<GmailMessage | null> {
  const parsed = GmailMessageResultSchema.safeParse(await call('gmailMessage', { id }))
  if (!parsed.success) throw new IntegrationApiError(GENERIC)
  return parsed.data.message
}

/** Cria um rascunho no Gmail. Não envia: isso só a pessoa faz, por lá. */
export async function createGmailDraft(draft: GmailDraftInput): Promise<void> {
  await call('createGmailDraft', draft)
}

/** Apaga no backend o status, os tokens e os dados copiados. Google e GitHub são revogados também no serviço. */
export async function disconnectIntegration(input: DisconnectIntegrationInput): Promise<void> {
  await call<DisconnectIntegrationInput, unknown>(
    DISCONNECT[input.provider] ?? 'disconnectIntegration',
    input,
  )
}
