import { randomBytes } from 'node:crypto'
import type { z } from 'zod'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions'
import {
  AcceptInviteInputSchema,
  CasaPersonLinkInputSchema,
  ChangeMemberRoleInputSchema,
  CreateInviteInputSchema,
  CreateSharedSpaceInputSchema,
  DeleteSpaceInputSchema,
  LeaveSpaceInputSchema,
  ListSpaceInvitesInputSchema,
  RemoveMemberInputSchema,
  RevokeInviteInputSchema,
  SCHEMA_VERSION,
  SpaceAuditInputSchema,
  TransferSpaceInputSchema,
  type SpaceErrorCode,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { generateInviteToken } from '../domain/invites'
import { createSpaceService, type SpaceService } from '../application/spaces.service'
import { createFirestoreStore } from '../infrastructure/firestore-store'

/** Região europeia: alinhada aos dados (ver docs/DECISIONS.md, ADR-017). */
export const REGION = 'europe-west1'

/** Endereço público do app, usado nos links dos e-mails. */
export const APP_URL = 'https://life-os-c856a.web.app'

type CallableCode =
  | 'not-found'
  | 'permission-denied'
  | 'failed-precondition'
  | 'invalid-argument'
  | 'resource-exhausted'
  | 'unauthenticated'
  | 'internal'

/** Traduz códigos de domínio para códigos de erro do Firebase Functions. */
const CODE_MAP: Record<SpaceErrorCode, CallableCode> = {
  'space.not_found': 'not-found',
  'space.forbidden': 'permission-denied',
  'space.personal_locked': 'failed-precondition',
  'space.last_owner': 'failed-precondition',
  'space.invalid_target': 'invalid-argument',
  'space.quota_exceeded': 'resource-exhausted',
  'space.target_quota': 'failed-precondition',
  'space.name_mismatch': 'invalid-argument',
  'invite.invalid': 'not-found',
  'invite.expired': 'failed-precondition',
  'invite.already_used': 'failed-precondition',
  'invite.email_mismatch': 'permission-denied',
  'invite.email_unverified': 'permission-denied',
  'invite.revoked': 'failed-precondition',
  'invite.limit_reached': 'resource-exhausted',
  'validation.failed': 'invalid-argument',
  'receipt.invalid_image': 'invalid-argument',
  'receipt.quota_exceeded': 'resource-exhausted',
  'casa.split_mismatch': 'invalid-argument',
  'casa.item_invalid': 'invalid-argument',
  'casa.total_invalid': 'invalid-argument',
  'casa.extras_invalid': 'invalid-argument',
  'casa.payers_mismatch': 'invalid-argument',
  'casa.person_invalid': 'failed-precondition',
  'casa.group_invalid': 'failed-precondition',
  'casa.version_conflict': 'failed-precondition',
  'casa.list_changed': 'failed-precondition',
  'casa.list_missing': 'not-found',
  'casa.link_invalid': 'not-found',
  'casa.item_gone': 'not-found',
  'casa.person_linked': 'failed-precondition',
  'casa.account_linked': 'failed-precondition',
  'casa.menu_missing': 'failed-precondition',
  'casa.guest_left': 'failed-precondition',
  'casa.guests_full': 'resource-exhausted',
  'mail.not_configured': 'failed-precondition',
  'mail.no_recipients': 'failed-precondition',
  'mail.sender_unverified': 'failed-precondition',
  'mail.quota_exceeded': 'resource-exhausted',
  'mail.refused': 'failed-precondition',
  'mcp.limit_reached': 'resource-exhausted',
  'mcp.record_missing': 'not-found',
  'assistant.disabled': 'failed-precondition',
  'assistant.off': 'failed-precondition',
  'assistant.month_reached': 'resource-exhausted',
  'assistant.day_reached': 'resource-exhausted',
  // `internal` faria a tela trocar a mensagem por uma genérica.
  'assistant.unavailable': 'failed-precondition',
  'assistant.conversation_full': 'failed-precondition',
  'assistant.conversation_missing': 'not-found',
  'assistant.capture_missing': 'failed-precondition',
  'account.owns_spaces': 'failed-precondition',
  'account.login_required': 'failed-precondition',
  'account.email_mismatch': 'invalid-argument',
}

let service: SpaceService | undefined

/** Serviço criado sob demanda, para que importar o módulo não toque no banco. */
export function spaces(): SpaceService {
  service ??= createSpaceService({
    store: createFirestoreStore(getFirestore(), () => getStorage().bucket()),
    now: () => new Date(),
    newWorkspaceId: () => randomBytes(12).toString('base64url'),
    newToken: generateInviteToken,
  })
  return service
}

interface Caller {
  uid: string
  email: string | undefined
  emailVerified: boolean
}

export function requireCaller(request: CallableRequest<unknown>): Caller {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Entre na sua conta para continuar.')
  }
  const email = request.auth.token.email
  return {
    uid: request.auth.uid,
    email: typeof email === 'string' ? email : undefined,
    emailVerified: request.auth.token.email_verified === true,
  }
}

export function parseInput<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) throw new HttpsError('invalid-argument', 'Dados inválidos.')
  return result.data
}

/** Executa um caso de uso convertendo erros de domínio. Logs nunca incluem dados pessoais. */
export async function run<T>(operation: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof HttpsError) throw error
    if (error instanceof DomainError) {
      throw new HttpsError(CODE_MAP[error.code], error.message, { code: error.code })
    }
    logger.error('spaces.internal_error', {
      operation,
      errorName: error instanceof Error ? error.name : 'unknown',
      schemaVersion: SCHEMA_VERSION,
    })
    throw new HttpsError('internal', 'Não foi possível concluir agora. Tente novamente.')
  }
}

const callableOptions = { region: REGION } as const

export const ensurePersonalSpace = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  return run('ensurePersonalSpace', () => spaces().ensurePersonalSpace({ uid: caller.uid }))
})

export const createSharedSpace = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CreateSharedSpaceInputSchema, request.data)
  return run('createSharedSpace', () =>
    spaces().createSharedSpace({ uid: caller.uid, name: input.name }),
  )
})

export const createInvite = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CreateInviteInputSchema, request.data)
  return run('createInvite', () =>
    spaces().createInvite({
      actorUid: caller.uid,
      workspaceId: input.workspaceId,
      email: input.email,
      role: input.role,
      casaPersonId: input.casaPersonId,
    }),
  )
})

export const acceptInvite = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(AcceptInviteInputSchema, request.data)
  return run('acceptInvite', () =>
    spaces().acceptInvite({
      uid: caller.uid,
      authEmail: caller.email,
      emailVerified: caller.emailVerified,
      token: input.token,
    }),
  )
})

export const revokeInvite = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(RevokeInviteInputSchema, request.data)
  return run('revokeInvite', () =>
    spaces().revokeInvite({
      actorUid: caller.uid,
      workspaceId: input.workspaceId,
      inviteId: input.inviteId,
    }),
  )
})

export const changeMemberRole = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(ChangeMemberRoleInputSchema, request.data)
  return run('changeMemberRole', () =>
    spaces().changeMemberRole({
      actorUid: caller.uid,
      workspaceId: input.workspaceId,
      targetUid: input.targetUid,
      role: input.role,
    }),
  )
})

export const removeMember = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(RemoveMemberInputSchema, request.data)
  return run('removeMember', () =>
    spaces().removeMember({
      actorUid: caller.uid,
      workspaceId: input.workspaceId,
      targetUid: input.targetUid,
    }),
  )
})

export const leaveSpace = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(LeaveSpaceInputSchema, request.data)
  return run('leaveSpace', () =>
    spaces().leaveSpace({ uid: caller.uid, workspaceId: input.workspaceId }),
  )
})

export const transferSpace = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(TransferSpaceInputSchema, request.data)
  return run('transferSpace', () => spaces().transferSpace({ actorUid: caller.uid, ...input }))
})

/** Apaga o espaço e tudo o que é dele (ADR-158). Prazo maior: o tempo depende do que há nele. */
export const deleteSpace = onCall({ ...callableOptions, timeoutSeconds: 300 }, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(DeleteSpaceInputSchema, request.data)
  return run('deleteSpace', () => spaces().deleteSpace({ uid: caller.uid, ...input }))
})

export const listSpaceInvites = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(ListSpaceInvitesInputSchema, request.data)
  return run('listSpaceInvites', () => spaces().listInvites({ uid: caller.uid, ...input }))
})

/** Auditoria do espaço para o dono. As regras negam a coleção a qualquer cliente (ADR-157). */
export const listSpaceAudit = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(SpaceAuditInputSchema, request.data)
  return run('listSpaceAudit', () => spaces().listAudit({ uid: caller.uid, ...input }))
})

/** Vincula a conta de quem chama. O uid nunca vem do pedido (ADR-089). */
export const linkOwnCasaPerson = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CasaPersonLinkInputSchema, request.data)
  return run('linkOwnCasaPerson', () => spaces().linkOwnCasaPerson({ uid: caller.uid, ...input }))
})

export const unlinkCasaPerson = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CasaPersonLinkInputSchema, request.data)
  return run('unlinkCasaPerson', () =>
    spaces().unlinkCasaPerson({ actorUid: caller.uid, ...input }),
  )
})

/**
 * Encerra todas as sessões do usuário (remoção de dispositivos). O cliente recebe
 * o encerramento na próxima renovação do token.
 */
export const revokeMySessions = onCall(callableOptions, async (request) => {
  const caller = requireCaller(request)
  return run('revokeMySessions', async () => {
    await getAuth().revokeRefreshTokens(caller.uid)
    await getFirestore().collection('securityAudit').add({
      action: 'session.revoked_all',
      actorUid: caller.uid,
      workspaceId: null,
      targetUid: null,
      at: new Date().toISOString(),
      metadata: {},
    })
    return { revoked: true }
  })
})
