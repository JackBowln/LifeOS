import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import {
  ASSISTANT_CONVERSATIONS_SHOWN,
  ASSISTANT_TURNS_MAX,
  AssistantConversationSchema,
  AssistantSettingsSchema,
  WorkspaceSchema,
} from '@lifeos/contracts'
import type { AssistantStore } from '../application/assistant.service'
import { createRecordReader, memberDoc, roleOf } from './record-reader'

/** Só o servidor lê e grava estas coleções: as regras negam por padrão. */
export function createAssistantStore(db: Firestore): AssistantStore {
  const settingsDoc = (uid: string) => db.doc(`assistantSettings/${uid}`)
  const monthDoc = (month: string) => db.doc(`assistantUsage/${month}`)
  const dayDoc = (uid: string) => db.doc(`assistantDaily/${uid}`)
  const vectorsOf = (workspaceId: string) =>
    db.collection(`assistantVectors/${workspaceId}/records`)
  const conversationsOf = (uid: string) => db.collection(`users/${uid}/assistantConversations`)
  const newAudit = () => db.collection('securityAudit').doc()

  return {
    ...createRecordReader(db),

    async workspaceIds(uid) {
      return (await db.collection(`users/${uid}/memberships`).listDocuments()).map(({ id }) => id)
    },

    async workspace(id) {
      return WorkspaceSchema.safeParse((await db.doc(`workspaces/${id}`).get()).data()).data ?? null
    },

    async settings(uid) {
      const { data } = AssistantSettingsSchema.safeParse((await settingsDoc(uid).get()).data())
      return data ?? { enabled: false, semantic: false }
    },

    async saveSettings(uid, settings) {
      await settingsDoc(uid).set(settings)
    },

    async authorizeSpace(workspaceId, uid, at, allowed, audit) {
      return db.runTransaction(async (tx) => {
        const ref = db.doc(`workspaces/${workspaceId}`)
        const [space, member] = await tx.getAll(ref, memberDoc(db, workspaceId, uid))
        const parsed = WorkspaceSchema.safeParse(space!.data()).data ?? null
        if (!allowed(parsed, roleOf(member!))) return false
        tx.update(ref, { assistantAt: at })
        tx.create(newAudit(), audit)
        return true
      })
    },

    async usage(month, day, uid) {
      const [spent, daily] = await db.getAll(monthDoc(month), dayDoc(uid))
      return {
        micros: (spent!.get('micros') as number | undefined) ?? 0,
        questions: daily!.get('day') === day ? (daily!.get('questions') as number) : 0,
      }
    },

    async reserve({ month, micros, cap, question }) {
      return db.runTransaction(async (tx) => {
        const spent = (await tx.get(monthDoc(month))).get('micros') as number | undefined
        const daily = question ? await tx.get(dayDoc(question.uid)) : null
        const asked =
          question && daily?.get('day') === question.day ? (daily.get('questions') as number) : 0
        if (question && asked >= question.max) return 'day'
        if ((spent ?? 0) + micros > cap) return 'month'
        tx.set(monthDoc(month), { micros: (spent ?? 0) + micros })
        if (question) tx.set(dayDoc(question.uid), { day: question.day, questions: asked + 1 })
        return 'ok'
      })
    },

    async adjust(month, micros) {
      await monthDoc(month).update({ micros: FieldValue.increment(micros) })
    },

    async audit(entry) {
      await newAudit().create(entry)
    },

    async vectors(workspaceId) {
      const snap = await vectorsOf(workspaceId).get()
      return snap.docs.map((doc) => {
        const bytes = Uint8Array.from(doc.get('vector') as Buffer)
        return {
          key: doc.id,
          hash: doc.get('hash') as string,
          vector: new Float32Array(bytes.buffer),
        }
      })
    },

    async saveVectors(workspaceId, vectors, stale) {
      const writer = db.bulkWriter()
      const writes = [
        ...vectors.map(({ key, hash, vector }) =>
          // Em bytes: uma lista criaria uma entrada de índice por número.
          writer.set(vectorsOf(workspaceId).doc(key), { hash, vector: Buffer.from(vector.buffer) }),
        ),
        ...stale.map((key) => writer.delete(vectorsOf(workspaceId).doc(key))),
      ]
      await Promise.all([writer.close(), ...writes])
    },

    async deleteVectors(workspaceId) {
      await db.recursiveDelete(vectorsOf(workspaceId))
    },

    async conversations(uid) {
      const snap = await conversationsOf(uid)
        .orderBy('updatedAt', 'desc')
        .limit(ASSISTANT_CONVERSATIONS_SHOWN)
        .select('title', 'updatedAt')
        .get()
      return snap.docs.map((doc) => ({
        id: doc.id,
        title: doc.get('title') as string,
        updatedAt: doc.get('updatedAt') as string,
      }))
    },

    async conversation(uid, id) {
      const snap = await conversationsOf(uid).doc(id).get()
      return AssistantConversationSchema.safeParse(snap.data()).data ?? null
    },

    async createConversation(uid, id, conversation) {
      await conversationsOf(uid).doc(id).create(conversation)
    },

    async appendTurn(uid, id, turn) {
      return db.runTransaction(async (tx) => {
        const ref = conversationsOf(uid).doc(id)
        const { data } = AssistantConversationSchema.safeParse((await tx.get(ref)).data())
        if (!data || data.turns.length >= ASSISTANT_TURNS_MAX) return false
        tx.update(ref, { turns: [...data.turns, turn], updatedAt: turn.at })
        return true
      })
    },

    async deleteConversations(uid, id) {
      if (id) await conversationsOf(uid).doc(id).delete()
      else await db.recursiveDelete(conversationsOf(uid))
    },

    async resolveCapture({ uid, conversationId, turnId }, item, allowed, audit) {
      return db.runTransaction(async (tx) => {
        const ref = conversationsOf(uid).doc(conversationId)
        const [snap, member] = await tx.getAll(ref, memberDoc(db, audit.workspaceId!, uid))
        const { data } = AssistantConversationSchema.safeParse(snap!.data())
        const turn = data?.turns.find(({ id }) => id === turnId)
        if (!data || turn?.capture?.status !== 'pending') return null
        if (item) {
          if (!allowed(roleOf(member!))) return null
          const created = item(turn.capture.text)
          tx.create(db.doc(`workspaces/${created.workspaceId}/inboxItems/${created.id}`), created)
          tx.create(newAudit(), audit)
        }
        const resolved = {
          ...turn,
          capture: {
            ...turn.capture,
            status: item ? ('created' as const) : ('dismissed' as const),
          },
        }
        tx.update(ref, { turns: data.turns.map((entry) => (entry === turn ? resolved : entry)) })
        return resolved
      })
    },
  }
}
