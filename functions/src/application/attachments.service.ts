import type { AttachmentUsage, CleanupAttachmentsResult, WorkspaceRole } from '@lifeos/contracts'
import { ATTACHMENT_QUOTA_BYTES } from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { orphanObjects, usedBytes, type StoredObject } from '../domain/attachments'

/** Portas: o adaptador do Firebase implementa; os testes usam um falso. */
export interface AttachmentStore {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  listObjects(workspaceId: string): Promise<StoredObject[]>
  /** Ids de anexos citados por item de coleção ou capa de tarefa do espaço, inclusive na lixeira. */
  referencedIds(workspaceId: string): Promise<Set<string>>
  deleteObject(name: string): Promise<void>
}

export interface AttachmentsService {
  usage(workspaceId: string, uid: string): Promise<AttachmentUsage>
  cleanup(workspaceId: string, uid: string): Promise<CleanupAttachmentsResult>
}

export function createAttachmentsService(
  store: AttachmentStore,
  now: () => Date,
): AttachmentsService {
  /** Qualquer membro vê o uso; só owner e editor limpam. Não membro não sabe nada do espaço. */
  async function requireRole(
    workspaceId: string,
    uid: string,
    allowed: readonly WorkspaceRole[],
  ): Promise<void> {
    const role = await store.role(workspaceId, uid)
    if (role === null || !allowed.includes(role)) throw new DomainError('space.forbidden')
  }

  return {
    async usage(workspaceId, uid) {
      await requireRole(workspaceId, uid, ['owner', 'editor', 'viewer'])
      const objects = await store.listObjects(workspaceId)
      return { usedBytes: usedBytes(objects), limitBytes: ATTACHMENT_QUOTA_BYTES }
    },

    async cleanup(workspaceId, uid) {
      await requireRole(workspaceId, uid, ['owner', 'editor'])
      // Objetos antes de referências: um item salvo depois da lista não aparece como órfão.
      const objects = await store.listObjects(workspaceId)
      const orphans = orphanObjects(objects, await store.referencedIds(workspaceId), now())
      for (const orphan of orphans) await store.deleteObject(orphan.name)
      return { removed: orphans.length, kept: objects.length - orphans.length }
    },
  }
}
