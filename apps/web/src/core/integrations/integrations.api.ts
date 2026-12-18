import { httpsCallable } from 'firebase/functions'
import { FirebaseError } from 'firebase/app'
import {
  IntegrationStatusSchema,
  ListenBrainzRecentSchema,
  type CompleteIntegrationInput,
  type ConnectListenBrainzInput,
  type IntegrationProvider,
  type IntegrationStatus,
  type ListenBrainzRecent,
  type ListenBrainzRecentInput,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'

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
    if (error.code === 'functions/unavailable' || error.code === 'functions/deadline-exceeded') {
      return 'Sem conexão. Verifique a internet e tente de novo.'
    }
    if (error.code === 'functions/unauthenticated') return 'Sua sessão expirou. Entre novamente.'
    if (error.code === 'functions/internal') return GENERIC
    if (error.message) return error.message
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

/**
 * Pede ao backend a URL de autorização do serviço. A origem atual vai junto: o backend só aceita
 * origens da própria lista, e a rota de retorno é montada a partir dela.
 */
export async function startIntegrationAuth(provider: IntegrationProvider): Promise<string> {
  const { url } = await call<{ provider: IntegrationProvider; origin: string }, { url: string }>(
    'startIntegrationAuth',
    { provider, origin: window.location.origin },
  )
  if (!url.startsWith('https://')) throw new IntegrationApiError(GENERIC)
  return url
}

/** Conclui a conexão com os parâmetros que o serviço devolveu à rota de retorno. */
export async function completeIntegrationAuth(
  input: CompleteIntegrationInput,
): Promise<IntegrationStatus> {
  const data = await call<CompleteIntegrationInput, unknown>('completeIntegrationAuth', input)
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
