import type { Auth } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'
import {
  DocumentSchema,
  EmailPreferencesSchema,
  InviteSchema,
  parsePreferencesSafely,
  TASK_STATUSES,
  WorkspaceRoleSchema,
} from '@lifeos/contracts'
import type { DigestStore, InviteEmailStore } from '../application/emails.service'

const DAY_MS = 86_400_000
const addDays = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10)

export function createInviteEmailStore(db: Firestore): InviteEmailStore {
  /** Só o servidor lê e grava: as regras negam por padrão. */
  const dayRef = (uid: string, day: string) => db.doc(`inviteEmailSends/${uid}_${day}`)
  const idsOf = (value: unknown) => (Array.isArray(value) ? (value as string[]) : [])
  return {
    async role(workspaceId, uid) {
      const snap = await db.doc(`workspaces/${workspaceId}/members/${uid}`).get()
      return WorkspaceRoleSchema.safeParse(snap.get('role')).data ?? null
    },

    async invite(inviteId) {
      return InviteSchema.safeParse((await db.doc(`invites/${inviteId}`).get()).data()).data ?? null
    },

    async reserveInvite(uid, day, inviteId, cap) {
      const ref = dayRef(uid, day)
      return db.runTransaction(async (tx) => {
        const ids = idsOf((await tx.get(ref)).get('inviteIds'))
        if (ids.includes(inviteId)) return true
        if (ids.length >= cap) return false
        tx.set(ref, { inviteIds: [...ids, inviteId] })
        return true
      })
    },

    async releaseInvite(uid, day, inviteId) {
      const ref = dayRef(uid, day)
      await db.runTransaction(async (tx) => {
        const ids = idsOf((await tx.get(ref)).get('inviteIds'))
        tx.set(ref, { inviteIds: ids.filter((id) => id !== inviteId) })
      })
    },
  }
}

export function createDigestStore(db: Firestore, auth: Pick<Auth, 'getUsers'>): DigestStore {
  const preferences = async (uid: string) =>
    parsePreferencesSafely((await db.doc(`users/${uid}/preferences/current`).get()).data())
  const sendRef = (uid: string) => db.doc(`emailDigestSends/${uid}`)
  return {
    async subscribers() {
      const snap = await db.collection('emailPreferences').where('digest', '==', true).get()
      return snap.docs.flatMap((entry) => {
        const { data } = EmailPreferencesSchema.safeParse(entry.data())
        return data ? [{ uid: entry.id, hour: data.digestHour }] : []
      })
    },

    async timeZone(uid) {
      return (await preferences(uid)).timeZone
    },

    async email(uid) {
      const { users } = await auth.getUsers([{ uid }])
      const user = users[0]
      return user?.email && user.emailVerified && !user.disabled ? user.email : null
    },

    async reserveDay(uid, day) {
      return db.runTransaction(async (tx) => {
        if ((await tx.get(sendRef(uid))).get('day') === day) return false
        tx.set(sendRef(uid), { day })
        return true
      })
    },

    async releaseDay(uid) {
      await sendRef(uid).delete()
    },

    async counts(uid, today) {
      const { disabledAlertRules } = await preferences(uid)
      const enabled = (rule: string) => !disabledAlertRules.includes(rule)
      const [spaces, documents] = await Promise.all([
        db.collection(`users/${uid}/memberships`).select().get(),
        db.collection(`users/${uid}/documents`).where('state', '==', 'active').get(),
      ])
      const tasks = await Promise.all(
        spaces.docs.map(({ id }) =>
          db
            .collection(`workspaces/${id}/tasks`)
            .where('state', '==', 'active')
            .where(
              'status',
              'in',
              TASK_STATUSES.filter((status) => status !== 'done'),
            )
            .select('dueDate')
            .get(),
        ),
      )
      const due = tasks.flatMap((snap) =>
        snap.docs.flatMap((task) => {
          const date: unknown = task.get('dueDate')
          return typeof date === 'string' ? [date] : []
        }),
      )
      const tomorrow = addDays(today, 1)
      return {
        overdue: enabled('tarefa-atrasada') ? due.filter((date) => date < today).length : 0,
        today: due.filter((date) => date === today).length,
        tomorrow: enabled('prazo-amanha') ? due.filter((date) => date === tomorrow).length : 0,
        // Mesma conta de documentStatus, no app: vencido, ou dentro do lembrete escolhido.
        documents: enabled('documento-vencendo')
          ? documents.docs.filter((entry) => {
              const { data } = DocumentSchema.safeParse(entry.data())
              return data?.expiryDate && data.expiryDate <= addDays(today, data.reminderDays ?? -1)
            }).length
          : 0,
      }
    },
  }
}
