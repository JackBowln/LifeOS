import type { DocumentSnapshot, Firestore, Query } from 'firebase-admin/firestore'
import {
  CASA_DEFAULT_LIST_ID,
  CASA_DEFAULT_LIST_NAME,
  CasaListLinkSchema,
  CasaShoppingItemSchema,
  CasaShoppingListSchema,
} from '@lifeos/contracts'
import type { CasaLinkStore, LinkAccess } from '../application/casa-link.service'
import { memberDoc, roleOf } from './record-reader'

/** Links ainda não desligados de uma lista. Só igualdades: não pede índice composto. */
export const openLinksOf = (db: Firestore, workspaceId: string, listId: string): Query =>
  db
    .collection('casaListLinks')
    .where('workspaceId', '==', workspaceId)
    .where('listId', '==', listId)
    .where('revokedAt', '==', null)

/** A lista fixa vale mesmo sem documento (ADR-152). */
function nameOf(snap: DocumentSnapshot): string | null {
  if (!snap.exists) return snap.id === CASA_DEFAULT_LIST_ID ? CASA_DEFAULT_LIST_NAME : null
  const list = CasaShoppingListSchema.safeParse(snap.data()).data
  return list?.state === 'active' ? list.name : null
}

export function createCasaLinkStore(db: Firestore): CasaLinkStore {
  /** Só o servidor lê e grava: as regras negam por padrão. */
  const links = db.collection('casaListLinks')
  const listDoc = (workspaceId: string, listId: string) =>
    db.doc(`workspaces/${workspaceId}/casaShoppingLists/${listId}`)
  const shopping = (workspaceId: string) => db.collection(`workspaces/${workspaceId}/casaShopping`)

  async function readAccess(id: string, getAll: Firestore['getAll']): Promise<LinkAccess | null> {
    const link = CasaListLinkSchema.safeParse((await getAll(links.doc(id)))[0]!.data()).data
    if (!link) return null
    const [member, list] = await getAll(
      memberDoc(db, link.workspaceId, link.createdBy),
      listDoc(link.workspaceId, link.listId),
    )
    return { link, creatorRole: roleOf(member!), listName: nameOf(list!) }
  }

  return {
    async role(workspaceId, uid) {
      return roleOf(await memberDoc(db, workspaceId, uid).get())
    },

    async listName(workspaceId, listId) {
      return nameOf(await listDoc(workspaceId, listId).get())
    },

    async openLinks(workspaceId, listId) {
      const snap = await openLinksOf(db, workspaceId, listId).get()
      return snap.docs.flatMap((entry) => CasaListLinkSchema.safeParse(entry.data()).data ?? [])
    },

    async replaceLinks({ workspaceId, listId }, next, audit) {
      // Fora de transação, para não travar a coleção: um link gerado neste instante vale como
      // gerado depois, e o próximo desligamento alcança todos os que estiverem abertos.
      const open = await openLinksOf(db, workspaceId, listId).get()
      if (!next && open.empty) return
      const batch = db.batch()
      for (const entry of open.docs) batch.update(entry.ref, { revokedAt: audit.at })
      if (next) batch.create(links.doc(next.id), next.link)
      batch.create(db.collection('securityAudit').doc(), audit)
      await batch.commit()
    },

    access: (id) => readAccess(id, (...refs) => db.getAll(...refs)),

    async visibleItems(workspaceId) {
      const snap = await shopping(workspaceId).where('state', 'in', ['to_buy', 'bought']).get()
      return snap.docs.flatMap((entry) => CasaShoppingItemSchema.safeParse(entry.data()).data ?? [])
    },

    async changeItem(id, itemId, change) {
      await db.runTransaction(async (tx) => {
        const access = await readAccess(id, (...refs) => tx.getAll(...refs))
        const ref = access && shopping(access.link.workspaceId).doc(itemId)
        const item = ref
          ? (CasaShoppingItemSchema.safeParse((await tx.get(ref)).data()).data ?? null)
          : null
        const next = change(access, item)
        if (ref && next !== item) tx.set(ref, next)
      })
    },
  }
}
