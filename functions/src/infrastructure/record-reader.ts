import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore'
import { WorkspaceRoleSchema, type WorkspaceRole } from '@lifeos/contracts'
import type { RecordReader } from '../application/records'

export const memberDoc = (db: Firestore, workspaceId: string, uid: string) =>
  db.doc(`workspaces/${workspaceId}/members/${uid}`)

export const roleOf = (snap: DocumentSnapshot): WorkspaceRole | null =>
  WorkspaceRoleSchema.safeParse(snap.get('role')).data ?? null

export function createRecordReader(db: Firestore): RecordReader {
  return {
    async role(workspaceId, uid) {
      return roleOf(await memberDoc(db, workspaceId, uid).get())
    },

    async recent(workspaceId, collection, limit) {
      const snap = await db
        .collection(`workspaces/${workspaceId}/${collection}`)
        .orderBy('updatedAt', 'desc')
        .limit(limit)
        .get()
      return snap.docs.map((entry) => entry.data())
    },

    async record(workspaceId, collection, id) {
      return (await db.collection(`workspaces/${workspaceId}/${collection}`).doc(id).get()).data()
    },
  }
}
