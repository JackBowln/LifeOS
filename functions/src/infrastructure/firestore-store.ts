import type { Firestore, Transaction } from 'firebase-admin/firestore'
import type { Storage } from 'firebase-admin/storage'
import {
  CasaPersonLinkSchema,
  InviteSchema,
  MemberSchema,
  MembershipSchema,
  WorkspaceSchema,
  type CasaPersonLink,
  type Invite,
  type Member,
  type Membership,
  type Workspace,
} from '@lifeos/contracts'
import type { AuditEntry, SpaceStore, SpaceTx } from '../application/ports'

/** Caminhos canônicos no Firestore (ver docs/ARCHITECTURE.md). */
const paths = {
  workspace: (id: string) => `workspaces/${id}`,
  members: (id: string) => `workspaces/${id}/members`,
  member: (id: string, uid: string) => `workspaces/${id}/members/${uid}`,
  membershipsOf: (uid: string) => `users/${uid}/memberships`,
  membership: (uid: string, id: string) => `users/${uid}/memberships/${id}`,
  invite: (id: string) => `invites/${id}`,
  casaPerson: (id: string, personId: string) => `workspaces/${id}/casaPeople/${personId}`,
  casaLinks: (id: string) => `workspaces/${id}/casaPersonLinks`,
  casaLink: (id: string, personId: string) => `workspaces/${id}/casaPersonLinks/${personId}`,
  schedule: (id: string) => `workspaces/${id}/scheduleEntries`,
  audit: () => 'securityAudit',
}

/** Dados vindos do banco são validados ao sair: schema divergente vira erro interno, não dado silencioso. */
function parseStored<T>(
  schema: { parse: (value: unknown) => T },
  value: unknown,
  where: string,
): T {
  try {
    return schema.parse(value)
  } catch {
    throw new Error(`Documento inválido em ${where}`)
  }
}

/** SpaceStore sobre Firestore (Admin SDK). Transações garantem leitura e escrita atômicas. */
export function createFirestoreStore(
  db: Firestore,
  bucket: () => ReturnType<Storage['bucket']>,
): SpaceStore {
  return {
    transaction<T>(work: (tx: SpaceTx) => Promise<T>): Promise<T> {
      return db.runTransaction(async (t: Transaction) => {
        const tx: SpaceTx = {
          async getWorkspace(id) {
            const snap = await t.get(db.doc(paths.workspace(id)))
            return snap.exists
              ? parseStored(WorkspaceSchema, snap.data(), paths.workspace(id))
              : null
          },
          async getMember(workspaceId, uid) {
            const snap = await t.get(db.doc(paths.member(workspaceId, uid)))
            return snap.exists
              ? parseStored(MemberSchema, snap.data(), paths.member(workspaceId, uid))
              : null
          },
          async listMembers(workspaceId) {
            const snap = await t.get(db.collection(paths.members(workspaceId)))
            return snap.docs.map((d) => parseStored(MemberSchema, d.data(), d.ref.path))
          },
          async listMemberships(uid) {
            const snap = await t.get(db.collection(paths.membershipsOf(uid)))
            return snap.docs.map((d) => parseStored(MembershipSchema, d.data(), d.ref.path))
          },
          async getInvite(inviteId) {
            const snap = await t.get(db.doc(paths.invite(inviteId)))
            return snap.exists
              ? parseStored(InviteSchema, snap.data(), paths.invite(inviteId))
              : null
          },
          async listInvites(workspaceId) {
            const snap = await t.get(
              db.collection('invites').where('workspaceId', '==', workspaceId),
            )
            return snap.docs.map((d) => ({
              ...parseStored(InviteSchema, d.data(), d.ref.path),
              id: d.id,
            }))
          },
          async getCasaPerson(workspaceId, personId) {
            const snap = await t.get(db.doc(paths.casaPerson(workspaceId, personId)))
            return snap.exists ? { active: snap.get('active') === true } : null
          },
          async getCasaLink(workspaceId, personId) {
            const path = paths.casaLink(workspaceId, personId)
            const snap = await t.get(db.doc(path))
            return snap.exists ? parseStored(CasaPersonLinkSchema, snap.data(), path) : null
          },
          async findCasaLinkOf(workspaceId, uid) {
            const snap = await t.get(
              db.collection(paths.casaLinks(workspaceId)).where('uid', '==', uid).limit(1),
            )
            const found = snap.docs[0]
            return found ? parseStored(CasaPersonLinkSchema, found.data(), found.ref.path) : null
          },
          async listScheduleIdsOf(workspaceId, uid) {
            const mine = db.collection(paths.schedule(workspaceId)).where('createdBy', '==', uid)
            return (await t.get(mine.select())).docs.map(({ id }) => id)
          },
          setWorkspace(workspace: Workspace) {
            t.set(db.doc(paths.workspace(workspace.id)), workspace)
          },
          deleteWorkspace(id: string) {
            t.delete(db.doc(paths.workspace(id)))
          },
          setMember(workspaceId: string, member: Member) {
            t.set(db.doc(paths.member(workspaceId, member.uid)), member)
          },
          deleteMember(workspaceId: string, uid: string) {
            t.delete(db.doc(paths.member(workspaceId, uid)))
          },
          setMembership(uid: string, membership: Membership) {
            t.set(db.doc(paths.membership(uid, membership.workspaceId)), membership)
          },
          deleteMembership(uid: string, workspaceId: string) {
            t.delete(db.doc(paths.membership(uid, workspaceId)))
          },
          setInvite(inviteId: string, invite: Invite) {
            t.set(db.doc(paths.invite(inviteId)), invite)
          },
          deleteInvite(inviteId: string) {
            t.delete(db.doc(paths.invite(inviteId)))
          },
          setCasaLink(link: CasaPersonLink) {
            t.set(db.doc(paths.casaLink(link.workspaceId, link.personId)), link)
          },
          deleteCasaLink(workspaceId: string, personId: string) {
            t.delete(db.doc(paths.casaLink(workspaceId, personId)))
          },
          deleteScheduleEntry(workspaceId: string, entryId: string) {
            t.delete(db.doc(`${paths.schedule(workspaceId)}/${entryId}`))
          },
          addAudit(entry: AuditEntry) {
            t.set(db.collection(paths.audit()).doc(), entry)
          },
          async listAudit(workspaceId, max, after) {
            let query = db
              .collection(paths.audit())
              .where('workspaceId', '==', workspaceId)
              .orderBy('at', 'desc')
              .limit(max)
            if (after) {
              const last = await t.get(db.collection(paths.audit()).doc(after))
              if (last.get('workspaceId') !== workspaceId) return null
              query = query.startAfter(last)
            }
            const snap = await t.get(query)
            return snap.docs.map((d) => ({ ...(d.data() as AuditEntry), id: d.id }))
          },
        }
        return work(tx)
      })
    },

    async purge(workspaceId) {
      // Os links públicos saem primeiro: são a única porta que não pede conta.
      for (const name of ['casaListLinks', 'casaMenuGuests']) {
        const links = await db.collection(name).where('workspaceId', '==', workspaceId).get()
        await Promise.all(links.docs.map(({ ref }) => ref.delete()))
      }
      await bucket().deleteFiles({ prefix: `workspaces/${workspaceId}/` })
      await db.recursiveDelete(db.doc(`assistantVectors/${workspaceId}`))
      // As subcoleções vêm do banco, e não de uma lista: um módulo novo também é apagado.
      const collections = await db.doc(paths.workspace(workspaceId)).listCollections()
      for (const collection of collections)
        if (collection.id !== 'members') await db.recursiveDelete(collection)
    },
  }
}
