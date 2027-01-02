import { getStorage } from 'firebase-admin/storage'
import type { Firestore } from 'firebase-admin/firestore'
import { WorkspaceRoleSchema, noteImageIds } from '@lifeos/contracts'
import type { AttachmentStore } from '../application/attachments.service'

/** Ids de anexos gravados num valor de item: a lista de fotos e os campos de Imagem e Arquivo. */
function idsIn(value: unknown, into: Set<string>): void {
  if (!Array.isArray(value)) return
  for (const entry of value) {
    if (entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'string') {
      into.add((entry as { id: string }).id)
    }
  }
}

export function createAttachmentsStore(db: Firestore): AttachmentStore {
  return {
    async role(workspaceId, uid) {
      const snap = await db.doc(`workspaces/${workspaceId}/members/${uid}`).get()
      if (!snap.exists) return null
      const parsed = WorkspaceRoleSchema.safeParse(snap.get('role'))
      return parsed.success ? parsed.data : null
    },

    async listObjects(workspaceId) {
      const [files] = await getStorage()
        .bucket()
        .getFiles({ prefix: `workspaces/${workspaceId}/attachments/` })
      return files.map((file) => ({
        name: file.name,
        size: Number(file.metadata.size ?? 0),
        created: new Date(file.metadata.timeCreated ?? 0),
      }))
    },

    async referencedIds(workspaceId) {
      const [snap, tasks, notes] = await Promise.all([
        db
          .collection(`workspaces/${workspaceId}/items`)
          .select('photos', 'values', 'warranty')
          .get(),
        db.collection(`workspaces/${workspaceId}/tasks`).select('cover').get(),
        db.collection(`workspaces/${workspaceId}/notes`).select('body').get(),
      ])
      const ids = new Set<string>()
      for (const doc of tasks.docs) idsIn([doc.get('cover')], ids)
      // Restaurar uma versão antiga da nota tem que trazer as imagens dela.
      const versions = await Promise.all(
        notes.docs.map((note) => note.ref.collection('history').select('body').get()),
      )
      for (const doc of [notes, ...versions].flatMap(({ docs }) => docs))
        for (const id of noteImageIds(String(doc.get('body') ?? ''))) ids.add(id)
      for (const doc of snap.docs) {
        idsIn(doc.get('photos'), ids)
        idsIn(doc.get('warranty')?.receipts, ids)
        const values = doc.get('values')
        if (values && typeof values === 'object') {
          for (const value of Object.values(values as Record<string, unknown>)) idsIn(value, ids)
        }
      }
      return ids
    },

    async deleteObject(name) {
      await getStorage().bucket().file(name).delete({ ignoreNotFound: true })
    },
  }
}
