import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import type { z } from 'zod'
import { getFirebase } from '@/core/firebase/firebase'
import { assertOnline } from '@/core/offline/network'
import { outbox } from '@/core/offline/outbox'
import { splitRemoved, writeOrQueue } from '@/core/offline/write'
import { noteHistoryEntry } from '@/core/notes/note-history'
import {
  ConflictError,
  creationOf,
  subscribeWithOutbox,
  type Subscription,
} from '@/core/work/work.repo'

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
  | 'resumes'
  | 'studyCourses'
  | 'studyEntries'
  | 'transactions'
  | 'financeBudgets'
  | 'recurringExpenses'
  | 'songs'
  | 'songScores'
  | 'pdfAnnotations'
  | 'scheduleEntries'
  | 'trips'
  | 'tripItems'
  | 'places'
  | 'mindMaps'
  | 'recordLinks'
  | 'documentLinks'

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
  return subscribeWithOutbox(ref, pathOf(owner, name), schema, handlers)
}

export async function createOrg(
  owner: Owner,
  name: OrgName,
  id: string,
  data: Record<string, unknown>,
): Promise<void> {
  assertOnline()
  const { db } = getFirebase()
  await setDoc(doc(db, pathOf(owner, name), id), data)
}

/**
 * Atualiza com controle de concorrência otimista: só grava se a versão ainda for a esperada.
 * Mesmo contrato de updateRecord (work.repo). Só as notas têm fila sem conexão (ADR-113) e histórico:
 * `history` diz se a versão substituída é guardada pela regra das notas ou sempre.
 */
export async function updateOrg(
  owner: Owner,
  name: OrgName,
  id: string,
  expectedVersion: number,
  changes: Record<string, unknown>,
  uid: string,
  now: string,
  history: 'never' | 'rule' | 'always' = 'never',
): Promise<number> {
  if (name !== 'notes') assertOnline()
  const { db } = getFirebase()
  const path = pathOf(owner, name)
  const ref = doc(db, path, id)
  const base = outbox.currentVersion(path, id, expectedVersion)
  const direct = () =>
    runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref)
      if (!snapshot.exists()) throw new Error('Item não encontrado.')
      const current = snapshot.data()
      if (current.version !== base) throw new ConflictError()
      const kept =
        history === 'never' ? null : noteHistoryEntry(current, uid, now, history === 'always')
      if (kept) transaction.set(doc(ref, 'history', String(base)), kept)
      transaction.update(ref, {
        ...changes,
        version: base + 1,
        updatedBy: uid,
        updatedAt: now,
      })
    })
  if (name !== 'notes') {
    await direct()
    return base + 1
  }
  const queued = await writeOrQueue(
    [{ path, id, uid, kind: 'update', base, ...splitRemoved(changes), at: now, history }],
    direct,
  )
  return queued ? base : base + 1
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
  assertOnline()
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
  const path = pathOf(owner, name)
  const ref = doc(db, path, id)
  const direct = () =>
    runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref)
      if (snapshot.exists()) {
        // Resposta perdida: a transação se repete e encontra o que ela mesma gravou.
        const same = (key: string) => snapshot.get(key) === data[key]
        if (same('updatedAt') && same('updatedBy') && same('version')) return
        throw new ConflictError()
      }
      transaction.set(ref, data)
    })
  if (name === 'notes') await writeOrQueue([creationOf(path, id, data)], direct)
  else {
    assertOnline()
    await direct()
  }
}

/**
 * Cria um registro e atualiza outro, juntos ou nenhum. Id já usado ou versão trocada vira conflito:
 * dois aparelhos que confirmam a mesma coisa gravam uma vez só.
 */
export async function createOrgAndUpdate(
  owner: Owner,
  create: { name: OrgName; id: string; data: Record<string, unknown> },
  update: { name: OrgName; id: string; version: number; changes: Record<string, unknown> },
  uid: string,
  now: string,
): Promise<void> {
  assertOnline()
  const { db } = getFirebase()
  const created = doc(db, pathOf(owner, create.name), create.id)
  const updated = doc(db, pathOf(owner, update.name), update.id)
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(created)
    const current = await transaction.get(updated)
    // Resposta perdida: a transação se repete e encontra o que ela mesma gravou.
    if (existing.exists() && existing.get('createdAt') === now) return
    if (existing.exists() || current.get('version') !== update.version) throw new ConflictError()
    transaction.set(created, create.data)
    transaction.update(updated, {
      ...update.changes,
      version: update.version + 1,
      updatedBy: uid,
      updatedAt: now,
    })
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
  assertOnline()
  const { db } = getFirebase()
  await setDoc(doc(db, pathOf(owner, name), id), data)
}

/** Apaga um registro de forma definitiva. Só para dados sem histórico, como check-ins desfeitos. */
export async function deleteOrg(owner: Owner, name: OrgName, id: string): Promise<void> {
  assertOnline()
  const { db } = getFirebase()
  await deleteDoc(doc(db, pathOf(owner, name), id))
}

/** Grava vários registros da mesma coleção num lote: tudo ou nada. Limite do Firestore: 500. */
export async function createOrgBatch(
  owner: Owner,
  name: OrgName,
  records: { id: string; data: Record<string, unknown> }[],
): Promise<void> {
  assertOnline()
  const { db } = getFirebase()
  const batch = writeBatch(db)
  for (const record of records) {
    batch.set(doc(db, pathOf(owner, name), record.id), record.data)
  }
  await batch.commit()
}
