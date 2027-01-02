import type { ExportedPart, Membership } from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { personalWorkspaceId, type SpaceService } from './spaces.service'

/** Entrar de novo vale por este tempo: dá para baixar os dados e desconectar serviços no meio. */
const RECENT_LOGIN_MS = 10 * 60_000

export interface AccountStore {
  memberships(uid: string): Promise<Pick<Membership, 'workspaceId' | 'role'>[]>
  isMember(workspaceId: string, uid: string): Promise<boolean>
  exportPersonal(uid: string): Promise<ExportedPart>
  /** Só o que a pessoa consegue ver no app: acordo da Casa de que ela não participa fica de fora. */
  exportSpace(workspaceId: string, uid: string): Promise<ExportedPart>
  /** Espaço pessoal inteiro e tudo o que é da conta, dentro e fora de users/{uid}. Pode repetir. */
  purge(uid: string, email: string, personalSpaceId: string): Promise<void>
  addAudit(uid: string, at: string): Promise<void>
  /** Conta de acesso. Já não existir conta como removida. */
  deleteLogin(uid: string): Promise<void>
}

export interface AccountService {
  export(input: { uid: string; workspaceId?: string | undefined }): Promise<ExportedPart>
  delete(input: {
    uid: string
    authEmail: string | undefined
    email: string
    signedInAt: Date
  }): Promise<void>
}

/** Exportar os dados e excluir a conta (LIFE-69, ADR-166). */
export function createAccountService(
  store: AccountStore,
  spaces: () => Pick<SpaceService, 'leaveSpace'>,
  now: () => Date,
): AccountService {
  return {
    async export({ uid, workspaceId }) {
      if (!workspaceId) return store.exportPersonal(uid)
      if (!(await store.isMember(workspaceId, uid))) throw new DomainError('space.forbidden')
      return store.exportSpace(workspaceId, uid)
    },

    async delete({ uid, authEmail, email, signedInAt }) {
      if (now().getTime() - signedInAt.getTime() > RECENT_LOGIN_MS)
        throw new DomainError('account.login_required')
      if (!authEmail || authEmail.toLowerCase() !== email.toLowerCase())
        throw new DomainError('account.email_mismatch')

      const personal = personalWorkspaceId(uid)
      const shared = (await store.memberships(uid)).filter((m) => m.workspaceId !== personal)
      // Antes de apagar qualquer coisa: os registros de um espaço compartilhado são de todos.
      if (shared.some((m) => m.role === 'owner')) throw new DomainError('account.owns_spaces')

      for (const { workspaceId } of shared) {
        try {
          await spaces().leaveSpace({ uid, workspaceId })
        } catch (error) {
          // O espaço foi excluído no meio: não há de onde sair.
          if (!(error instanceof DomainError && error.code === 'space.not_found')) throw error
        }
      }
      await store.purge(uid, authEmail.toLowerCase(), personal)
      await store.addAudit(uid, now().toISOString())
      // Por último: se algo falhar antes, a pessoa ainda entra e repete.
      await store.deleteLogin(uid)
    },
  }
}
