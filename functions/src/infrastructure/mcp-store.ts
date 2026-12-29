import type { Auth } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'
import { McpAccessSchema, WorkspaceRoleSchema, WorkspaceSchema } from '@lifeos/contracts'
import type { McpStore } from '../application/mcp.service'

export function createMcpStore(db: Firestore, auth: Pick<Auth, 'getUsers'>): McpStore {
  /** Só o servidor lê e grava: as regras negam por padrão. */
  const accesses = db.collection('mcpAccess')
  const newAudit = () => db.collection('securityAudit').doc()
  const member = (workspaceId: string, uid: string) =>
    db.doc(`workspaces/${workspaceId}/members/${uid}`)
  const roleIn = (value: unknown) => WorkspaceRoleSchema.safeParse(value).data ?? null

  return {
    async access(id) {
      return McpAccessSchema.safeParse((await accesses.doc(id).get()).data()).data ?? null
    },

    async accessOf(uid) {
      const snap = await accesses.where('uid', '==', uid).get()
      return snap.docs.flatMap((entry) => {
        const { data } = McpAccessSchema.safeParse(entry.data())
        return data ? [{ ...data, id: entry.id }] : []
      })
    },

    async createAccess(id, access, max, audit) {
      return db.runTransaction(async (tx) => {
        const current = await tx.get(accesses.where('uid', '==', access.uid))
        if (current.size >= max) return false
        tx.create(accesses.doc(id), access)
        tx.create(newAudit(), audit)
        return true
      })
    },

    async deleteAccess(id, uid, audit) {
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(accesses.doc(id))
        if (snap.get('uid') !== uid) return false
        tx.delete(snap.ref)
        tx.create(newAudit(), audit)
        return true
      })
    },

    async sessionsValidAfter(uid) {
      const user = (await auth.getUsers([{ uid }])).users[0]
      if (!user || user.disabled) return null
      return new Date(user.tokensValidAfterTime ?? 0)
    },

    async role(workspaceId, uid) {
      return roleIn((await member(workspaceId, uid).get()).get('role'))
    },

    async spaceName(workspaceId) {
      const snap = await db.doc(`workspaces/${workspaceId}`).get()
      return WorkspaceSchema.safeParse(snap.data()).data?.name ?? null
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

    async addInboxItem(item, allowed, audit) {
      return db.runTransaction(async (tx) => {
        const role = roleIn((await tx.get(member(item.workspaceId, item.createdBy))).get('role'))
        if (!allowed(role)) return false
        tx.create(db.doc(`workspaces/${item.workspaceId}/inboxItems/${item.id}`), item)
        tx.update(accesses.doc(audit.metadata['access']!), { lastUsedAt: audit.at })
        tx.create(newAudit(), audit)
        return true
      })
    },

    async recordUse(accessId, audit) {
      const batch = db.batch()
      // `update` falha se o acesso foi revogado no meio da chamada: a leitura não segue.
      batch.update(accesses.doc(accessId), { lastUsedAt: audit.at })
      batch.create(newAudit(), audit)
      await batch.commit()
    },
  }
}
