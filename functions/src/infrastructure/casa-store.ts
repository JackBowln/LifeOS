import type { Firestore } from 'firebase-admin/firestore'
import {
  CasaGroupSchema,
  CasaPurchaseSchema,
  CasaShoppingItemSchema,
  WorkspaceRoleSchema,
} from '@lifeos/contracts'
import type { CasaStore } from '../application/casa.service'
import { openLinksOf } from './casa-link-store'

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

    async createPurchaseFromList(record, listId, itemIds, close) {
      const space = db.doc(`workspaces/${record.workspaceId}`)
      const ref = space.collection('casaPurchases').doc(record.id)
      const itemRefs = itemIds.map((id) => space.collection('casaShopping').doc(id))
      const links = await openLinksOf(db, record.workspaceId, listId).get()
      return db.runTransaction(async (tx) => {
        const [snap, ...found] = await tx.getAll(ref, ...itemRefs)
        // Antes de conferir os itens: no reenvio de um pedido já gravado, eles já saíram da lista.
        if (snap!.exists) return snap!.data() as typeof record
        const items = close(
          found.map((item) => CasaShoppingItemSchema.safeParse(item.data()).data ?? null),
        )
        const purchase = { ...record, listItems: items.map(({ name, qty }) => ({ name, qty })) }
        tx.set(ref, purchase)
        for (const link of links.docs) tx.update(link.ref, { revokedAt: record.createdAt })
        items.forEach((item, index) => tx.set(itemRefs[index]!, item))
        return purchase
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
