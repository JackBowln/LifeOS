import type { Firestore } from 'firebase-admin/firestore'
import { CasaGroupSchema, CasaPurchaseSchema, WorkspaceRoleSchema } from '@lifeos/contracts'
import type { CasaStore } from '../application/casa.service'

export function createCasaStore(db: Firestore): CasaStore {
  return {
    async role(workspaceId, uid) {
      const snap = await db.doc(`workspaces/${workspaceId}/members/${uid}`).get()
      if (!snap.exists) return null
      const parsed = WorkspaceRoleSchema.safeParse(snap.get('role'))
      return parsed.success ? parsed.data : null
    },

    async personIds(workspaceId) {
      const refs = await db.collection(`workspaces/${workspaceId}/casaPeople`).listDocuments()
      return new Set(refs.map((ref) => ref.id))
    },

    async activePersonIds(workspaceId) {
      const snap = await db
        .collection(`workspaces/${workspaceId}/casaPeople`)
        .where('active', '==', true)
        .select()
        .get()
      return new Set(snap.docs.map((doc) => doc.id))
    },

    async groupMemberIds(workspaceId, groupId) {
      const snap = await db.doc(`workspaces/${workspaceId}/casaGroups/${groupId}`).get()
      const group = CasaGroupSchema.safeParse(snap.data()).data
      return group?.active ? group.memberIds : null
    },

    async createOnce(workspaceId, collection, record) {
      const ref = db.doc(`workspaces/${workspaceId}/${collection}/${record.id}`)
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        if (snap.exists) return { record: snap.data() as typeof record, created: false }
        tx.set(ref, record)
        return { record, created: true }
      })
    },

    async updatePurchase(workspaceId, purchaseId, change) {
      const ref = db.doc(`workspaces/${workspaceId}/casaPurchases/${purchaseId}`)
      return db.runTransaction(async (tx) => {
        const current = CasaPurchaseSchema.safeParse((await tx.get(ref)).data()).data ?? null
        const next = change(current)
        if (next !== current) tx.set(ref, next)
        return next
      })
    },
  }
}
