import { httpsCallable } from 'firebase/functions'
import { FirebaseError } from 'firebase/app'
import type {
  CreatedMcpAccess,
  CreateMcpAccessInput,
  DeleteSpaceInput,
  ExportedPart,
  InvitableRole,
  McpAccessSummary,
  SpaceAuditInput,
  SpaceAuditPage,
  SpaceInvites,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'
import { functionMessage } from '@/core/firebase/function-error'

/** Erro exibível: a mensagem já vem em PT-BR do servidor ou é uma mensagem genérica segura. */
export class SpaceApiError extends Error {
  /** Código estável do domínio (ex.: invite.email_unverified), quando o backend envia. */
  readonly code: string | undefined

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'SpaceApiError'
    this.code = code
  }
}

const NETWORK_CODES = new Set(['functions/unavailable', 'functions/deadline-exceeded'])

function messageFor(error: unknown): string {
  if (error instanceof FirebaseError) {
    if (NETWORK_CODES.has(error.code)) return 'Sem conexão. Verifique a internet e tente de novo.'
    if (error.code === 'functions/internal')
      return 'Não foi possível concluir agora. Tente novamente.'
    if (error.code === 'functions/unauthenticated') return 'Sua sessão expirou. Entre novamente.'
    if (error.message) return functionMessage(error)
  }
  return 'Não foi possível concluir agora. Tente novamente.'
}

function domainCodeFor(error: unknown): string | undefined {
  if (error instanceof FirebaseError) {
    const details = (error as { details?: unknown }).details
    if (details && typeof details === 'object' && 'code' in details) {
      const code = (details as { code: unknown }).code
      return typeof code === 'string' ? code : undefined
    }
  }
  return undefined
}

/** `timeout` em ms, para função que demora mais que os 70 s padrão do SDK. */
export async function call<O>(
  name: string,
  input: Record<string, unknown>,
  timeout?: number,
): Promise<O> {
  const { functions } = getFirebase()
  try {
    const result = await httpsCallable<Record<string, unknown>, O>(
      functions,
      name,
      timeout ? { timeout } : undefined,
    )(input)
    return result.data
  } catch (error) {
    throw new SpaceApiError(messageFor(error), domainCodeFor(error))
  }
}

export interface CreatedInvite {
  inviteId: string
  token: string
  expiresAt: string
}

/** Chamadas aos casos de uso protegidos do backend (functions/). Nenhuma regra de acesso roda aqui. */
export const spacesApi = {
  ensurePersonalSpace: () =>
    call<{ workspaceId: string; created: boolean }>('ensurePersonalSpace', {}),

  createSharedSpace: (name: string) => call<{ workspaceId: string }>('createSharedSpace', { name }),

  createInvite: (input: {
    workspaceId: string
    email: string
    role: InvitableRole
    casaPersonId?: string
  }) => call<CreatedInvite>('createInvite', input),

  sendInviteEmail: (input: { workspaceId: string; token: string }) =>
    call<{ sent: true }>('sendInviteEmail', input),

  acceptInvite: (token: string) =>
    call<{ workspaceId: string; role: string; alreadyMember: boolean; casaLinked?: boolean }>(
      'acceptInvite',
      { token },
    ),

  revokeInvite: (input: { workspaceId: string; inviteId: string }) =>
    call<void>('revokeInvite', input),

  changeMemberRole: (input: { workspaceId: string; targetUid: string; role: InvitableRole }) =>
    call<void>('changeMemberRole', input),

  removeMember: (input: { workspaceId: string; targetUid: string }) =>
    call<void>('removeMember', input),

  leaveSpace: (workspaceId: string) => call<void>('leaveSpace', { workspaceId }),

  transferSpace: (input: { workspaceId: string; targetUid: string }) =>
    call<void>('transferSpace', input),

  /** O servidor tem 5 minutos: o tempo depende do que há no espaço. */
  deleteSpace: (input: DeleteSpaceInput) => call<void>('deleteSpace', { ...input }, 300_000),

  listSpaceInvites: (workspaceId: string) =>
    call<SpaceInvites>('listSpaceInvites', { workspaceId }),

  listSpaceAudit: (input: SpaceAuditInput) => call<SpaceAuditPage>('listSpaceAudit', { ...input }),

  revokeMySessions: () => call<{ revoked: boolean }>('revokeMySessions', {}),

  /** Sem espaço, a parte pessoal da conta. */
  exportMyData: (workspaceId?: string) =>
    call<ExportedPart>('exportMyData', workspaceId ? { workspaceId } : {}, 300_000),

  deleteMyAccount: (email: string) => call<void>('deleteMyAccount', { email }, 300_000),

  listMcpAccess: () => call<McpAccessSummary[]>('listMcpAccess', {}),

  createMcpAccess: (input: CreateMcpAccessInput) =>
    call<CreatedMcpAccess>('createMcpAccess', { ...input }),

  revokeMcpAccess: (id: string) => call<{ revoked: boolean }>('revokeMcpAccess', { id }),
}
