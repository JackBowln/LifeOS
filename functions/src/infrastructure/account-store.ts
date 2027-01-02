import type { Auth } from 'firebase-admin/auth'
import {
  FieldPath,
  type CollectionReference,
  type DocumentReference,
  type Firestore,
} from 'firebase-admin/firestore'
import type { Storage } from 'firebase-admin/storage'
import { MembershipSchema, type ExportedPart } from '@lifeos/contracts'
import type { AccountStore } from '../application/account.service'
import type { SpaceStore } from '../application/ports'

/** Documentos lidos ao mesmo tempo ao procurar subcoleções. */
const PARALLEL = 50

/** Fora de users/{uid}: um documento por conta, com o uid como id. */
const BY_UID = ['emailPreferences', 'emailDigestSends', 'assistantSettings', 'assistantDaily']
/** O id começa com o uid e um "_". */
const BY_PREFIX = ['integrationSecrets', 'inviteEmailSends']
/** Têm o campo `uid`. */
const BY_FIELD = ['integrationPending', 'mcpAccess']

export function createAccountStore(
  db: Firestore,
  bucket: () => ReturnType<Storage['bucket']>,
  auth: () => Pick<Auth, 'deleteUser'>,
  spaces: Pick<SpaceStore, 'purge'>,
): AccountStore {
  /** O documento e tudo abaixo dele. As coleções vêm do banco: um módulo novo também entra. */
  async function readTree(
    root: DocumentReference,
    query: (collection: CollectionReference) => FirebaseFirestore.Query = (collection) =>
      collection,
  ): Promise<ExportedPart['documents']> {
    const found: ExportedPart['documents'] = []
    const self = await root.get()
    if (self.exists) found.push({ path: self.ref.path, data: self.data()! })
    async function visit(ref: DocumentReference): Promise<void> {
      for (const collection of await ref.listCollections()) {
        const { docs } = await query(collection).get()
        for (const doc of docs) found.push({ path: doc.ref.path, data: doc.data() })
        for (let i = 0; i < docs.length; i += PARALLEL)
          await Promise.all(docs.slice(i, i + PARALLEL).map((doc) => visit(doc.ref)))
      }
    }
    await visit(root)
    return found
  }

  return {
    async memberships(uid) {
      const snap = await db.collection(`users/${uid}/memberships`).get()
      return snap.docs.map((doc) => MembershipSchema.parse(doc.data()))
    },

    async isMember(workspaceId, uid) {
      return (await db.doc(`workspaces/${workspaceId}/members/${uid}`).get()).exists
    },

    async exportPersonal(uid) {
      const documents = await readTree(db.doc(`users/${uid}`))
      const others = await db.getAll(
        ...['emailPreferences', 'assistantSettings'].map((name) => db.doc(`${name}/${uid}`)),
      )
      for (const doc of others)
        if (doc.exists) documents.push({ path: doc.ref.path, data: doc.data()! })
      return { documents, files: [] }
    },

    // shortcut: a resposta inteira tem de caber em 32 MB; dividir por coleção se um espaço passar.
    async exportSpace(workspaceId, uid) {
      const [documents, [files]] = await Promise.all([
        // A mesma exceção das regras: o servidor não passa por elas.
        readTree(db.doc(`workspaces/${workspaceId}`), (collection) =>
          collection.id === 'casaAgreements'
            ? collection.where('participantUids', 'array-contains', uid)
            : collection,
        ),
        bucket().getFiles({ prefix: `workspaces/${workspaceId}/attachments/` }),
      ])
      return { documents, files: files.map(({ name }) => name) }
    },

    async purge(uid, email, personalSpaceId) {
      const invites = db.collection('invites')
      const queries = [
        ...BY_FIELD.map((name) => db.collection(name).where('uid', '==', uid)),
        ...BY_PREFIX.map((name) =>
          db
            .collection(name)
            .where(FieldPath.documentId(), '>=', `${uid}_`)
            .where(FieldPath.documentId(), '<', `${uid}\``),
        ),
        // Convites que outras pessoas fizeram para este e-mail, aceitos ou não.
        invites.where('emailLower', '==', email),
        invites.where('acceptedBy', '==', uid),
        db.collection('casaMenuGuests').where('email', '==', email),
      ]
      const found = await Promise.all(queries.map((query) => query.get()))
      // Acessos e tokens primeiro: são as portas que não pedem a senha da conta.
      const refs = new Map(found.flatMap(({ docs }) => docs.map(({ ref }) => [ref.path, ref])))
      const writer = db.bulkWriter()
      const writes = [...refs.values(), ...BY_UID.map((name) => db.doc(`${name}/${uid}`))].map(
        (ref) => writer.delete(ref),
      )
      await Promise.all([...writes, writer.close()])

      await spaces.purge(personalSpaceId)
      await db.recursiveDelete(db.doc(`workspaces/${personalSpaceId}`))
      await db.recursiveDelete(db.doc(`users/${uid}`))
    },

    async addAudit(uid, at) {
      await db.collection('securityAudit').add({
        action: 'account.deleted',
        actorUid: uid,
        workspaceId: null,
        targetUid: null,
        at,
        metadata: {},
      })
    },

    async deleteLogin(uid) {
      try {
        await auth().deleteUser(uid)
      } catch (error) {
        if ((error as { code?: string }).code !== 'auth/user-not-found') throw error
      }
    },
  }
}
