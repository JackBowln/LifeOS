import type { Auth } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'
import {
  CasaMenuSchema,
  CasaMenuSendSchema,
  EmailPreferencesSchema,
  WorkspaceRoleSchema,
  type CasaMenuSend,
} from '@lifeos/contracts'
import type { CasaMenuStore } from '../application/casa-menu.service'

/** Limite do Firebase Auth e do Resend por chamada. */
const BATCH = 100

export function createCasaMenuStore(db: Firestore, auth: Auth): CasaMenuStore {
  const sends = (workspaceId: string) => db.collection(`workspaces/${workspaceId}/casaMenuSends`)
  const sendRef = (send: CasaMenuSend) => sends(send.workspaceId).doc(send.id)
  return {
    async role(workspaceId, uid) {
      const snap = await db.doc(`workspaces/${workspaceId}/members/${uid}`).get()
      return WorkspaceRoleSchema.safeParse(snap.get('role')).data ?? null
    },

    async menu(workspaceId, weekStart) {
      const snap = await db.doc(`workspaces/${workspaceId}/casaMenus/${weekStart}`).get()
      return CasaMenuSchema.safeParse(snap.data()).data ?? null
    },

    async memberEmails(workspaceId) {
      // shortcut: só os 100 primeiros membros, dividir em lotes se um espaço passar disso.
      const members = await db
        .collection(`workspaces/${workspaceId}/members`)
        .limit(BATCH)
        .select()
        .get()
      if (members.empty) return []
      // Só quem ligou o cardápio por e-mail (ADR-145).
      const choices = await db.getAll(
        ...members.docs.map(({ id }) => db.doc(`emailPreferences/${id}`)),
      )
      const accepted = choices.filter(
        (entry) => EmailPreferencesSchema.safeParse(entry.data()).data?.casaMenu,
      )
      if (accepted.length === 0) return []
      const { users } = await auth.getUsers(accepted.map(({ id }) => ({ uid: id })))
      return users.flatMap(({ email, emailVerified, disabled }) =>
        email && emailVerified && !disabled ? [email] : [],
      )
    },

    async reserveSend(send, since, cap) {
      const ref = sendRef(send)
      return db.runTransaction(async (tx) => {
        const existing = CasaMenuSendSchema.safeParse((await tx.get(ref)).data()).data
        if (existing) return existing
        const recent = await tx.get(
          sends(send.workspaceId).where('requestedAt', '>', since).limit(cap),
        )
        if (recent.size >= cap) return null
        tx.set(ref, send)
        return send
      })
    },

    async finishSend(send) {
      await sendRef(send).set(send)
    },

    async cancelSend(send) {
      await sendRef(send).delete()
    },
  }
}
