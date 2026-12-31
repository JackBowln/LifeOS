import { shallowRef } from 'vue'
import { browserStorage, type RecoveryStorage } from '@/core/notes/note-recovery'
import { ConflictError } from './errors'

/**
 * Fila de alterações feitas sem conexão (ADR-113). Fica no armazenamento do navegador, numa chave por
 * conta e registro, para sobreviver a um reinício. Cada registro tem no máximo uma alteração na fila:
 * editar de novo junta os campos.
 */

type Fields = Record<string, unknown>

export interface PendingWrite {
  /** Coleção, por exemplo "workspaces/abc/tasks". */
  path: string
  id: string
  uid: string
  kind: 'create' | 'update'
  /** Versão da conta em que a edição se baseou. */
  base: number
  changes: Fields
  /** Campos a retirar do documento. */
  removed: string[]
  /** Momento da edição, gravado como updatedAt. */
  at: string
  /** Quando o registro entrou na fila: define a ordem de envio. */
  queuedAt: string
  /** Muda a cada edição: diz se o que foi enviado ainda é o que está na fila. */
  revision: number
  /** O histórico guarda a versão substituída: não, pela regra da coleção, ou sempre. */
  history: 'never' | 'rule' | 'always'
  /** Vale a última alteração, sem perguntar: item e nome de lista de compras (ADR-152). */
  lastWins?: boolean
  status: 'pending' | 'conflict' | 'refused'
}

export type NewWrite = Pick<
  PendingWrite,
  'path' | 'id' | 'uid' | 'kind' | 'base' | 'changes' | 'removed' | 'at' | 'history' | 'lastWins'
>

const PREFIX = 'lifeos.fila.v1'
const HISTORY_RANK = { never: 0, rule: 1, always: 2 } as const

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Junta uma edição nova à que já esperava. A base continua a primeira: foi nela que a pessoa editou. */
export function mergeWrite(previous: PendingWrite, next: NewWrite): PendingWrite {
  const changes: Fields = { ...previous.changes, ...next.changes }
  for (const key of next.removed) delete changes[key]
  const removed = new Set([
    ...previous.removed.filter((key) => !(key in next.changes)),
    ...next.removed,
  ])
  const create = previous.kind === 'create'
  if (create) Object.assign(changes, { updatedAt: next.at, updatedBy: next.uid })
  return {
    ...previous,
    changes,
    removed: create ? [] : [...removed],
    at: next.at,
    revision: previous.revision + 1,
    history:
      HISTORY_RANK[next.history] > HISTORY_RANK[previous.history] ? next.history : previous.history,
  }
}

/** Só o que mudou em relação à conta: senão um conflito mostraria campos em que ninguém mexeu. */
export function onlyChanged(write: NewWrite, stored: Fields | undefined): NewWrite {
  if (write.kind === 'create' || !stored) return write
  return {
    ...write,
    changes: Object.fromEntries(
      Object.entries(write.changes).filter(([key, value]) => !same(value, stored[key])),
    ),
    removed: write.removed.filter((key) => key in stored),
  }
}

/** O registro como ficará depois do envio. A versão continua a da conta. */
export function applyWrite(stored: Fields | undefined, write: PendingWrite): Fields {
  const next = { ...stored, ...write.changes, updatedAt: write.at, updatedBy: write.uid }
  for (const key of write.removed) delete (next as Fields)[key]
  return next
}

/** Projetos antes das tarefas, porque a regra confere se o projeto existe; criações antes de edições. */
export function sendOrder(a: PendingWrite, b: PendingWrite): number {
  const rank = (write: PendingWrite) =>
    (write.path.endsWith('/projects') ? 0 : 2) + (write.kind === 'create' ? 0 : 1)
  return rank(a) - rank(b) || a.queuedAt.localeCompare(b.queuedAt)
}

export function createOutbox(storage: () => RecoveryStorage | null) {
  const entries = shallowRef<PendingWrite[]>([])
  const listeners = new Set<() => void>()
  /** O que a conta tinha na última leitura, por registro. */
  const seen = new Map<string, Fields>()
  /** Versões que o próprio envio trocou: uma tela aberta ainda pode citar a anterior. */
  const moved = new Map<string, number>()
  /** Já aceito pela conta, mas talvez ainda fora da leitura ao vivo: sem isto, o item piscaria. */
  const landed = new Map<string, { write: PendingWrite; version: number }>()
  let owner: string | null = null

  const recordKey = (path: string, id: string) => `${path}/${id}`
  const storageKey = (write: Pick<PendingWrite, 'uid' | 'path' | 'id'>) =>
    `${PREFIX}:${write.uid}/${recordKey(write.path, write.id)}`

  function read(uid: string): { key: string; write: PendingWrite }[] {
    const source = storage()
    const found: { key: string; write: PendingWrite }[] = []
    try {
      for (let i = 0; source && i < source.length; i += 1) {
        const key = source.key(i)
        if (!key?.startsWith(`${PREFIX}:${uid}/`)) continue
        try {
          found.push({ key, write: JSON.parse(source.getItem(key) ?? '') as PendingWrite })
        } catch {
          // Entrada ilegível: fica onde está, sem travar as outras.
        }
      }
    } catch {
      return []
    }
    return found
  }

  /** Relê do navegador: outra aba da mesma conta pode ter mudado a fila. */
  function reload(): void {
    entries.value = owner ? read(owner).map(({ write }) => write) : []
    for (const listener of listeners) listener()
  }

  function save(write: PendingWrite): void {
    const target = storage()
    // Sem onde guardar, a alteração se perderia: quem chamou precisa mostrar a falha.
    if (!target) throw new Error('Armazenamento indisponível.')
    target.setItem(storageKey(write), JSON.stringify(write))
    reload()
  }

  function find(path: string, id: string): PendingWrite | undefined {
    return entries.value.find((write) => write.path === path && write.id === id)
  }

  function remove(write: PendingWrite): void {
    storage()?.removeItem(storageKey(write))
    reload()
  }

  /** Troca a versão citada pela tela pela que o envio da fila deixou na conta. */
  function currentVersion(path: string, id: string, version: number): number {
    let result = version
    for (;;) {
      const next = moved.get(`${recordKey(path, id)}@${result}`)
      if (next === undefined) return result
      result = next
    }
  }

  function withLanded(path: string, stored: Fields[]): Fields[] {
    const mine = [...landed].filter(([, { write }]) => write.path === path)
    if (mine.length === 0) return stored
    const byId = new Map(stored.map((record) => [String(record.id), record]))
    for (const [key, { write, version }] of mine) {
      const current = byId.get(write.id)
      if (current && Number(current.version) >= version) landed.delete(key)
      else byId.set(write.id, { ...applyWrite(current, write), version })
    }
    return [...byId.values()]
  }

  return {
    entries,
    find,
    save,
    remove,
    reload,
    currentVersion,
    lastSeen: (path: string, id: string): Fields | null => seen.get(recordKey(path, id)) ?? null,

    open(uid: string): void {
      owner = uid
      reload()
    },

    close(): void {
      owner = null
      seen.clear()
      moved.clear()
      landed.clear()
      reload()
    },

    put(input: NewWrite): void {
      const existing = find(input.path, input.id)
      if (existing && existing.status !== 'pending')
        throw new ConflictError('Decida antes sobre a alteração deste item que não foi enviada.')
      if (existing) return save(mergeWrite(existing, input))
      const write = onlyChanged(input, seen.get(recordKey(input.path, input.id)))
      if (write.kind === 'update' && Object.keys(write.changes).length + write.removed.length === 0)
        return
      save({
        ...write,
        base: currentVersion(input.path, input.id, input.base),
        queuedAt: input.at,
        revision: 0,
        status: 'pending',
      })
    },

    /** A conta aceitou `sent`. O que foi editado durante o envio continua na fila, sobre a versão nova. */
    settle(sent: PendingWrite, version: number): void {
      if (version > sent.base) moved.set(`${recordKey(sent.path, sent.id)}@${sent.base}`, version)
      if (sent.lastWins) landed.set(recordKey(sent.path, sent.id), { write: sent, version })
      reload()
      const current = find(sent.path, sent.id)
      if (!current) return
      if (current.revision === sent.revision) remove(current)
      else save({ ...current, kind: 'update', base: version })
    },

    /** Põe por cima dos dados da conta o que ainda não foi enviado. */
    overlay(path: string, stored: Fields[]): Fields[] {
      const docs = withLanded(path, stored)
      for (const stored of docs) seen.set(recordKey(path, String(stored.id)), stored)
      const pending = new Map(
        entries.value
          .filter((write) => write.path === path && write.status === 'pending')
          .map((write) => [write.id, write]),
      )
      if (pending.size === 0) return docs
      const merged = docs.map((stored) => {
        const write = pending.get(String(stored.id))
        pending.delete(String(stored.id))
        return write ? { ...applyWrite(stored, write), version: stored.version } : stored
      })
      const created = [...pending.values()]
        .filter((write) => write.kind === 'create')
        .map((write) => applyWrite(undefined, write))
      return [...created, ...merged].sort((a, b) =>
        String(b.updatedAt).localeCompare(String(a.updatedAt)),
      )
    },

    onChange(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    count: (uid: string) => read(uid).length,

    clear(uid: string): void {
      for (const { key } of read(uid)) storage()?.removeItem(key)
      reload()
    },
  }
}

export const outbox = createOutbox(browserStorage)

if (typeof window !== 'undefined')
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key.startsWith(PREFIX)) outbox.reload()
  })
