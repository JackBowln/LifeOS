import type { Auth } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'
import {
  CASA_MENU_GUESTS_MAX,
  CasaMenuGuestSchema,
  CasaMenuSchema,
  CasaMenuSendSchema,
  EmailPreferencesSchema,
  WorkspaceRoleSchema,
  type CasaMenuSend,
} from '@lifeos/contracts'
import type { CasaMenuStore } from '../application/casa-menu.service'
import type { MenuGuestStore } from '../application/casa-menu-guests.service'
import { createInviteEmailStore } from './email-store'

/** O Resend aceita 100 e-mails por chamada, e parte é de quem não tem conta. */
const MEMBERS = 100 - CASA_MENU_GUESTS_MAX

/** Só o servidor lê e grava: as regras negam por padrão. */
export function createMenuGuestStore(db: Firestore): MenuGuestStore {
  const all = db.collection('casaMenuGuests')
  const of = (workspaceId: string) => all.where('workspaceId', '==', workspaceId)
  const read = (snap: FirebaseFirestore.DocumentSnapshot) =>
    CasaMenuGuestSchema.safeParse(snap.data()).data ?? null
  const readAll = (snap: FirebaseFirestore.QuerySnapshot) =>
    snap.docs.flatMap((entry) => {
      const guest = read(entry)
      return guest ? [{ ...guest, token: entry.id }] : []
    })
  const { role, reserveInvite, releaseInvite } = createInviteEmailStore(db)
  return {
    role,
    reserveInvite,
    releaseInvite,

    async guests(workspaceId) {
      return readAll(await of(workspaceId).get())
    },

    async guest(token) {
      return read(await all.doc(token).get())
    },

    async addGuest({ token, ...guest }) {
      return db.runTransaction(async (tx) => {
        const same = await tx.get(of(guest.workspaceId).where('email', '==', guest.email))
        const [existing] = readAll(same)
        if (existing) return existing
        tx.set(all.doc(token), guest)
        return { ...guest, token }
      })
    },

    async answer(token, state, at) {
      return db.runTransaction(async (tx) => {
        const ref = all.doc(token)
        // Removida pelo dono enquanto a pessoa respondia: não volta.
        if (!(await tx.get(ref)).exists) return false
        tx.update(ref, { state, answeredAt: at })
        return true
      })
    },

    async removeGuest(token) {
      await all.doc(token).delete()
    },
  }
}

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
      // shortcut: só os 80 primeiros membros, dividir em lotes se um espaço passar disso.
      const members = await db
        .collection(`workspaces/${workspaceId}/members`)
        .limit(MEMBERS)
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

    async confirmedGuests(workspaceId) {
      const guests = await createMenuGuestStore(db).guests(workspaceId)
      return guests.filter(({ state }) => state === 'confirmed')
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
