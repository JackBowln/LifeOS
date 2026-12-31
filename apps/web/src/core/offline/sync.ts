import {
  deleteField,
  doc,
  getDocFromServer,
  runTransaction,
  type DocumentReference,
} from 'firebase/firestore'
import { getFirebase } from '@/core/firebase/firebase'
import { noteHistoryEntry } from '@/core/notes/note-history'
import { HISTORY_FIELDS, historyEntryOf, type WorkCollection } from '@/core/work/work.repo'
import { useToastStore } from '@/core/ui/toast.store'
import { describeWrite } from './describe'
import { ConflictError } from './errors'
import { isOnline } from './network'
import { outbox, sendOrder, type PendingWrite } from './outbox'

/** Envio da fila (ADR-113). Uma alteração por vez, cada uma conferida contra a versão da conta. */

type Fields = Record<string, unknown>

const refOf = (write: PendingWrite): DocumentReference =>
  doc(getFirebase().db, write.path, write.id)

function historyOf(write: PendingWrite, stored: Fields): Fields | null {
  if (write.history === 'never') return null
  const name = write.path.split('/').at(-1)
  if (name === 'notes')
    return noteHistoryEntry(stored, write.uid, write.at, write.history === 'always')
  return HISTORY_FIELDS[name as WorkCollection]
    ? historyEntryOf(name as WorkCollection, stored, write.base)
    : null
}

/** Devolve a versão que ficou na conta, ou "discarded" quando a alteração já não faz sentido. */
async function send(write: PendingWrite): Promise<number | 'discarded'> {
  const ref = refOf(write)
  // As regras só aceitam registro novo ativo: o que foi criado e apagado sem conexão vai em dois passos.
  // As listas de compras não têm lixeira: o item nasce no estado em que estiver.
  const bornDeleted = write.kind === 'create' && !write.lastWins && write.changes.state !== 'active'
  const version = await runTransaction(getFirebase().db, async (transaction) => {
    const stored = (await transaction.get(ref)).data()
    if (!stored) {
      if (write.kind !== 'create') throw new ConflictError()
      transaction.set(
        ref,
        bornDeleted
          ? {
              ...write.changes,
              state: 'active',
              deletedAt: null,
              updatedAt: write.changes.createdAt,
            }
          : write.changes,
      )
      return bornDeleted ? null : 0
    }
    // Um envio anterior chegou, mas a resposta se perdeu. Ou outra aba enviou primeiro.
    if (stored.updatedAt === write.at && stored.updatedBy === write.uid)
      return stored.version as number
    if (write.lastWins) {
      const version = stored.version as number
      // Alguém removeu enquanto isso: marcar não traz o item de volta.
      if (version !== write.base && stored.state === 'removed') return 'discarded'
      transaction.update(ref, {
        ...write.changes,
        // Dois aparelhos podem criar o mesmo registro, como o nome da lista fixa.
        createdBy: stored.createdBy,
        createdAt: stored.createdAt,
        version: version + 1,
        updatedBy: write.uid,
        updatedAt: write.at,
      })
      return version + 1
    }
    if (stored.version !== write.base) throw new ConflictError()
    const kept = historyOf(write, stored)
    if (kept) transaction.set(doc(ref, 'history', String(write.base)), kept)
    transaction.update(ref, {
      ...write.changes,
      ...Object.fromEntries(write.removed.map((key) => [key, deleteField()])),
      version: write.base + 1,
      updatedBy: write.uid,
      updatedAt: write.at,
    })
    return write.base + 1
  })
  return version ?? send(write)
}

/** O servidor leu e recusou. O resto (rede, limite, sessão) é tentado de novo depois. */
const isRefusal = (cause: unknown) =>
  cause instanceof Error &&
  'code' in cause &&
  ['permission-denied', 'invalid-argument', 'not-found'].includes(String(cause.code))

let running = false

export async function flushOutbox(): Promise<void> {
  if (running) return
  running = true
  try {
    for (;;) {
      const next = outbox.entries.value
        .filter((write) => write.status === 'pending')
        .sort(sendOrder)[0]
      if (!next || !isOnline.value) return
      try {
        const result = await send(next)
        if (result === 'discarded') outbox.remove(next)
        else outbox.settle(next, result)
      } catch (cause) {
        const status =
          cause instanceof ConflictError ? 'conflict' : isRefusal(cause) ? 'refused' : null
        if (!status) return
        const current = outbox.find(next.path, next.id)
        if (current) outbox.save({ ...current, status })
        // Some da tela na hora: a pessoa precisa saber qual foi. A faixa no topo guarda a decisão.
        if (current?.lastWins) {
          const { kind, name } = describeWrite(current, outbox.lastSeen(current.path, current.id))
          useToastStore().show({ text: `${kind}: ${name} não foi gravado.`, failed: true })
        }
      }
    }
  } finally {
    running = false
  }
}

/** O que está na conta agora, para a pessoa comparar. Nulo quando o registro não existe. */
export async function storedOf(write: PendingWrite): Promise<Fields | null> {
  return (await getDocFromServer(refOf(write))).data() ?? null
}

/** A pessoa escolheu a versão dela: vale sobre a que ela acabou de ver, que fica no histórico. */
export function keepMine(write: PendingWrite, seenVersion: number | null): void {
  outbox.save({
    ...write,
    base: seenVersion ?? write.base,
    history: write.status === 'conflict' ? 'always' : write.history,
    status: 'pending',
  })
}
