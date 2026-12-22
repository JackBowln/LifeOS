import type { Firestore } from 'firebase-admin/firestore'
import { WorkspaceRoleSchema } from '@lifeos/contracts'
import type { ReceiptsStore } from '../application/receipts.service'

/** Contador mensal do projeto: fica só no servidor (sem regra de cliente), por isso o teto vale. */
export function createReceiptsStore(db: Firestore): ReceiptsStore {
  return {
    async role(workspaceId, uid) {
      const snap = await db.doc(`workspaces/${workspaceId}/members/${uid}`).get()
      if (!snap.exists) return null
      const parsed = WorkspaceRoleSchema.safeParse(snap.get('role'))
      return parsed.success ? parsed.data : null
    },

    async reserveCall(yearMonth, cap) {
      const ref = db.doc(`visionUsage/${yearMonth}`)
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        const calls = (snap.get('calls') as number | undefined) ?? 0
        if (calls >= cap) return false
        tx.set(ref, { calls: calls + 1, updatedAt: new Date().toISOString() }, { merge: true })
        return true
      })
    },
  }
}
