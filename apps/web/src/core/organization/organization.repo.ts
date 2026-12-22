import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import type { z } from 'zod'
import { getFirebase } from '@/core/firebase/firebase'
import { ConflictError, type Subscription } from '@/core/work/work.repo'

/**
 * Acesso ao Firestore da organização pessoal (ADR-041 a ADR-043). Notas, coleções e itens ficam
 * no espaço (workspaces/{id}/...). Diário e documentos são do usuário (users/{uid}/...).
 * Os nomes espelham firestore.rules.
 */

export type OrgName =
  | 'notes'
  | 'collections'
  | 'items'
  | 'journalEntries'
  | 'documents'
  | 'habits'
  | 'habitCheckins'
  | 'focusSessions'
  | 'applications'
  | 'practiceItems'
  | 'practiceSessions'
  | 'interviews'
  | 'transactions'
  | 'songs'

/** Onde o registro vive: um espaço, ou a conta do usuário (registros privados). */
export type Owner = { workspaceId: string } | { uid: string }

function pathOf(owner: Owner, name: OrgName): string {
  return 'workspaceId' in owner
    ? `workspaces/${owner.workspaceId}/${name}`
    : `users/${owner.uid}/${name}`
}

/**
 * Assina uma coleção em tempo real. Documentos que não passam no contrato são descartados e
 * contados (ADR-027). O filtro usa um campo só, por igualdade ou intervalo: sem índice composto.
 */
export function subscribeOrg<S extends z.ZodType>(
  owner: Owner,
  name: OrgName,
  schema: S,
  handlers: {
    onData(items: z.infer<S>[], invalid: number): void
    onError(message: string): void
  },
  byField?: { field: string; value: string | null } | { field: string; from: string; to: string },
): Subscription {
  const { db } = getFirebase()
  const base = collection(db, pathOf(owner, name))
  const ref = !byField
    ? query(base, orderBy('updatedAt', 'desc'))
    : 'from' in byField
      ? query(
          base,
          where(byField.field, '>=', byField.from),
          where(byField.field, '<=', byField.to),
        )
      : query(base, where(byField.field, '==', byField.value))
  return onSnapshot(
    ref,
    (snapshot) => {
      const items: z.infer<S>[] = []
      let invalid = 0
      snapshot.docs.forEach((document: QueryDocumentSnapshot) => {
        const parsed = schema.safeParse(document.data())
        if (parsed.success) items.push(parsed.data as z.infer<S>)
        else invalid += 1
      })
      handlers.onData(items, invalid)
    },
    () => handlers.onError('Não foi possível carregar agora. Verifique sua conexão.'),
  )
}

export async function createOrg(
  owner: Owner,
  name: OrgName,
  id: string,
  data: Record<string, unknown>,
): Promise<void> {
  const { db } = getFirebase()
  await setDoc(doc(db, pathOf(owner, name), id), data)
}

/**
 * Atualiza com controle de concorrência otimista: só grava se a versão ainda for a esperada.
 * Mesmo contrato de updateRecord (work.repo). `keep` devolve o que vai para o histórico, na mesma
 * transação, ou nulo quando a versão atual não precisa ser guardada.
 */
export async function updateOrg(
  owner: Owner,
  name: OrgName,
  id: string,
  expectedVersion: number,
  changes: Record<string, unknown>,
  uid: string,
  now: string,
  keep?: (current: Record<string, unknown>) => Record<string, unknown> | null,
): Promise<number> {
  const { db } = getFirebase()
  const ref = doc(db, pathOf(owner, name), id)
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref)
    if (!snapshot.exists()) throw new Error('Item não encontrado.')
    const current = snapshot.data()
    if (current.version !== expectedVersion) throw new ConflictError()
    const kept = keep?.(current)
    if (kept) transaction.set(doc(ref, 'history', String(expectedVersion)), kept)
    transaction.update(ref, {
      ...changes,
      version: expectedVersion + 1,
      updatedBy: uid,
      updatedAt: now,
    })
    return expectedVersion + 1
  })
}

/**
 * Versões anteriores, da mais nova para a mais antiga.
 * shortcut: só as 50 mais novas aparecem; paginar se alguém precisar das outras, que seguem gravadas.
 */
export async function fetchOrgHistory(
  owner: Owner,
  name: OrgName,
  id: string,
): Promise<Record<string, unknown>[]> {
  const { db } = getFirebase()
  const snapshot = await getDocs(
    query(
      collection(db, pathOf(owner, name), id, 'history'),
      orderBy('version', 'desc'),
      limit(50),
    ),
  )
  return snapshot.docs.map((item) => item.data())
}

/** Cria só se o documento ainda não existe. Um id já usado vira conflito, nunca sobrescrita. */
export async function createOrgIfAbsent(
  owner: Owner,
  name: OrgName,
  id: string,
  data: Record<string, unknown>,
): Promise<void> {
  const { db } = getFirebase()
  const ref = doc(db, pathOf(owner, name), id)
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref)
    if (snapshot.exists()) throw new ConflictError()
    transaction.set(ref, data)
  })
}

/**
 * Grava (cria ou substitui) um registro com id conhecido. Usado por check-ins de hábito, que têm
 * um registro por hábito e dia: repetir a ação no mesmo dia só troca o valor.
 */
export async function upsertOrg(
  owner: Owner,
  name: OrgName,
  id: string,
  data: Record<string, unknown>,
): Promise<void> {
  const { db } = getFirebase()
  await setDoc(doc(db, pathOf(owner, name), id), data)
}

/** Apaga um registro de forma definitiva. Só para dados sem histórico, como check-ins desfeitos. */
export async function deleteOrg(owner: Owner, name: OrgName, id: string): Promise<void> {
  const { db } = getFirebase()
  await deleteDoc(doc(db, pathOf(owner, name), id))
}

/** Grava vários registros da mesma coleção num lote: tudo ou nada. Limite do Firestore: 500. */
export async function createOrgBatch(
  owner: Owner,
  name: OrgName,
  records: { id: string; data: Record<string, unknown> }[],
): Promise<void> {
  const { db } = getFirebase()
  const batch = writeBatch(db)
  for (const record of records) {
    batch.set(doc(db, pathOf(owner, name), record.id), record.data)
  }
  await batch.commit()
}
