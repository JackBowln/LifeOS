import {
  collection,
  deleteField,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  writeBatch,
  type DocumentReference,
  type Query,
} from 'firebase/firestore'
import type { z } from 'zod'
import { getFirebase } from '@/core/firebase/firebase'
import { ConflictError } from '@/core/offline/errors'
import { assertOnline, withinReach } from '@/core/offline/network'
import { outbox, type NewWrite } from '@/core/offline/outbox'
import { splitRemoved, writeOrQueue } from '@/core/offline/write'

/** Coleções de trabalho por espaço. Nomes espelham as regras (firestore.rules). */
export const WORK_COLLECTIONS = {
  tasks: 'tasks',
  projects: 'projects',
  inboxItems: 'inboxItems',
  projectTemplates: 'projectTemplates',
} as const
export type WorkCollection = keyof typeof WORK_COLLECTIONS

const pathOf = (workspaceId: string, name: WorkCollection) =>
  `workspaces/${workspaceId}/${WORK_COLLECTIONS[name]}`

export { ConflictError, ExpectedError } from '@/core/offline/errors'

/** Função que cancela a assinatura em tempo real. */
export type Subscription = () => void

/**
 * Assina uma coleção do espaço em tempo real. Documentos que não passam no contrato
 * são descartados e contados (nunca exibidos com dados inventados).
 */
export function subscribeCollection<S extends z.ZodType>(
  workspaceId: string,
  name: WorkCollection,
  schema: S,
  handlers: {
    onData(items: z.infer<S>[], invalid: number): void
    onError(message: string): void
  },
): Subscription {
  const { db } = getFirebase()
  const ref = query(
    collection(db, 'workspaces', workspaceId, WORK_COLLECTIONS[name]),
    orderBy('updatedAt', 'desc'),
  )
  return subscribeWithOutbox(ref, pathOf(workspaceId, name), schema, handlers)
}

/** Assina a consulta e mostra por cima dela o que ainda espera envio (ADR-113). */
export function subscribeWithOutbox<S extends z.ZodType>(
  ref: Query,
  path: string,
  schema: S,
  handlers: {
    onData(items: z.infer<S>[], invalid: number): void
    onError(message: string): void
  },
): Subscription {
  let stored: Record<string, unknown>[] | null = null
  const emit = (countInvalid: boolean) => {
    if (!stored) return
    const items: z.infer<S>[] = []
    let invalid = 0
    for (const data of outbox.overlay(path, stored)) {
      const parsed = schema.safeParse(data)
      if (parsed.success) items.push(parsed.data as z.infer<S>)
      else invalid += 1
    }
    handlers.onData(items, countInvalid ? invalid : 0)
  }
  const stopQueue = outbox.onChange(() => emit(false))
  const stopQuery = onSnapshot(
    ref,
    (snapshot) => {
      stored = snapshot.docs.map((document) => document.data())
      emit(true)
    },
    () => handlers.onError('Não foi possível carregar agora. Verifique sua conexão.'),
  )
  return () => {
    stopQueue()
    stopQuery()
  }
}

export function newRecordId(): string {
  return crypto.randomUUID()
}

/** Cria um documento com id escolhido pelo cliente (UUID). O servidor de regras valida o conteúdo. */
export async function createRecord(
  workspaceId: string,
  name: WorkCollection,
  id: string,
  data: Record<string, unknown>,
): Promise<void> {
  await createRecordsBatch(workspaceId, name, [{ id, data }])
}

/** Sentinela que remove um campo do documento num update (usado para retirar a repetição). */
export function removeField(): unknown {
  return deleteField()
}

/**
 * Atualiza com controle de concorrência otimista: só grava se a versão ainda for a esperada.
 * A versão sobe em 1 e o autor da alteração é registrado.
 */
/** Cria vários registros da mesma coleção num único lote (tudo ou nada). Limite do Firestore: 500 por lote. */
export async function createRecordsBatch(
  workspaceId: string,
  name: WorkCollection,
  records: { id: string; data: Record<string, unknown> }[],
): Promise<void> {
  const { db } = getFirebase()
  const path = pathOf(workspaceId, name)
  await writeOrQueue(
    records.map(({ id, data }) => creationOf(path, id, data)),
    () => {
      const batch = writeBatch(db)
      for (const { id, data } of records) batch.set(doc(db, path, id), data)
      return withinReach(batch.commit())
    },
  )
}

/** Registro novo na forma que a fila guarda. */
export function creationOf(path: string, id: string, data: Record<string, unknown>): NewWrite {
  return {
    path,
    id,
    uid: String(data.createdBy),
    kind: 'create',
    base: 0,
    ...splitRemoved(data),
    at: String(data.updatedAt),
    history: 'never',
  }
}

/**
 * Campos de conteúdo que entram no histórico de cada coleção (ADR-033 e ADR-035).
 * Controle (autoria, versão, ids) fica de fora; a entrada guarda só o que o usuário edita.
 */
export const HISTORY_FIELDS: Partial<Record<WorkCollection, readonly string[]>> = {
  tasks: [
    'title',
    'description',
    'status',
    'priority',
    'projectId',
    'dueDate',
    'estimateMinutes',
    'state',
    'deletedAt',
  ],
  projects: [
    'title',
    'description',
    'status',
    'priority',
    'startDate',
    'dueDate',
    'state',
    'deletedAt',
  ],
  inboxItems: ['text', 'url', 'kind', 'processedTaskId', 'state', 'deletedAt'],
}

/** Versão anterior de um registro: o conteúdo editável que estava gravado antes da alteração. */
export function historyEntryOf(
  name: WorkCollection,
  data: Record<string, unknown>,
  version: number,
): Record<string, unknown> {
  const entry: Record<string, unknown> = { version }
  for (const field of HISTORY_FIELDS[name] ?? []) entry[field] = data[field] ?? null
  entry.updatedBy = data.updatedBy
  entry.updatedAt = data.updatedAt
  return entry
}

/** Lê as versões anteriores de um registro, da mais recente para a mais antiga. */
export async function fetchHistory(
  workspaceId: string,
  name: WorkCollection,
  id: string,
): Promise<Record<string, unknown>[]> {
  assertOnline()
  const { db } = getFirebase()
  const snapshot = await getDocs(
    query(
      collection(db, 'workspaces', workspaceId, WORK_COLLECTIONS[name], id, 'history'),
      orderBy('version', 'desc'),
      limit(50),
    ),
  )
  return snapshot.docs.map((item) => item.data())
}

export function updateRecord(
  workspaceId: string,
  name: WorkCollection,
  id: string,
  expectedVersion: number,
  changes: Record<string, unknown>,
  uid: string,
  now: string,
): Promise<void> {
  return updateRecords(workspaceId, name, [{ id, expectedVersion, changes }], uid, now)
}

export interface RecordChange {
  id: string
  expectedVersion: number
  changes: Record<string, unknown>
  /** Falso quando nada do que o histórico guarda muda (ex.: só a posição no quadro). */
  history?: boolean
}

/** Altera vários registros da mesma coleção numa transação: tudo ou nada, cada um com sua versão. */
export async function updateRecords(
  workspaceId: string,
  name: WorkCollection,
  records: RecordChange[],
  uid: string,
  now: string,
): Promise<void> {
  const { db } = getFirebase()
  const path = pathOf(workspaceId, name)
  const refOf = (id: string) => doc(db, path, id)
  const current = records.map((record) => ({
    ...record,
    expectedVersion: outbox.currentVersion(path, record.id, record.expectedVersion),
  }))
  const direct = () =>
    runTransaction(db, async (transaction) => {
      const snapshots = await Promise.all(current.map(({ id }) => transaction.get(refOf(id))))
      current.forEach(({ id, expectedVersion, changes, history = true }, index) => {
        const data = snapshots[index]?.data()
        if (!data) throw new Error('Item não encontrado.')
        if (data.version !== expectedVersion) throw new ConflictError()
        if (history && HISTORY_FIELDS[name]) {
          // A versão anterior é gravada na mesma transação: sem alteração sem histórico.
          transaction.set(
            doc(refOf(id), 'history', String(expectedVersion)),
            historyEntryOf(name, data, expectedVersion),
          )
        }
        transaction.update(refOf(id), {
          ...changes,
          version: expectedVersion + 1,
          updatedBy: uid,
          updatedAt: now,
        })
      })
    })
  // Na fila, cada registro vai sozinho: um conflito num cartão não segura os outros.
  await writeOrQueue(
    current.map(({ id, expectedVersion, changes, history = true }) => ({
      path,
      id,
      uid,
      kind: 'update' as const,
      base: expectedVersion,
      ...splitRemoved(changes),
      at: now,
      history: history ? ('rule' as const) : ('never' as const),
    })),
    direct,
  )
}

/**
 * Transforma um item da caixa de entrada em tarefa, de forma atômica: cria a tarefa e arquiva o
 * item com o vínculo (processedTaskId). Se qualquer parte falhar, nada é gravado.
 */
export async function processInboxItemRecord(
  workspaceId: string,
  itemId: string,
  expectedVersion: number,
  taskId: string,
  taskData: Record<string, unknown>,
  uid: string,
  now: string,
): Promise<void> {
  // Tarefa e item mudam juntos: na fila, um poderia chegar sem o outro.
  assertOnline()
  if (outbox.find(pathOf(workspaceId, 'inboxItems'), itemId))
    throw new ConflictError('Espere o envio das alterações deste item e tente de novo.')
  const { db } = getFirebase()
  const itemRef: DocumentReference = doc(
    db,
    'workspaces',
    workspaceId,
    WORK_COLLECTIONS.inboxItems,
    itemId,
  )
  const taskRef: DocumentReference = doc(
    db,
    'workspaces',
    workspaceId,
    WORK_COLLECTIONS.tasks,
    taskId,
  )
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(itemRef)
    if (!snapshot.exists()) throw new Error('Item não encontrado.')
    const current = snapshot.data()
    if (current.version !== expectedVersion || current.state !== 'active') throw new ConflictError()
    transaction.set(
      doc(itemRef, 'history', String(expectedVersion)),
      historyEntryOf('inboxItems', current, expectedVersion),
    )
    transaction.set(taskRef, taskData)
    transaction.update(itemRef, {
      state: 'archived',
      processedTaskId: taskId,
      version: expectedVersion + 1,
      updatedBy: uid,
      updatedAt: now,
    })
  })
}
