import { describe, expect, it } from 'vitest'
import type { RecoveryStorage } from '@/core/notes/note-recovery'
import { createOutbox, sendOrder, type NewWrite, type PendingWrite } from './outbox'

function memory(): RecoveryStorage {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    key: (index) => [...data.keys()][index] ?? null,
    get length() {
      return data.size
    },
  }
}

const TASKS = 'workspaces/w/tasks'
const edit = (changes: Record<string, unknown>, extra: Partial<NewWrite> = {}): NewWrite => ({
  path: TASKS,
  id: 't1',
  uid: 'ana',
  kind: 'update',
  base: 3,
  changes,
  removed: [],
  at: '2026-01-01T10:00:00.000Z',
  history: 'rule',
  ...extra,
})

function setup(storage = memory()) {
  const box = createOutbox(() => storage)
  box.open('ana')
  return { box, storage, only: () => box.entries.value[0]! }
}

describe('fila sem conexão (ADR-113)', () => {
  it('sobrevive a um reinício, só para a mesma conta', () => {
    const { box, storage } = setup()
    box.put(edit({ title: 'Novo' }))
    expect(setup(storage).only().changes).toEqual({ title: 'Novo' })
    const other = createOutbox(() => storage)
    other.open('bia')
    expect(other.entries.value).toEqual([])
    other.clear('bia')
    expect(box.count('ana')).toBe(1)
    box.clear('ana')
    expect(box.count('ana')).toBe(0)
  })

  it('junta edições do mesmo registro e mantém a primeira base', () => {
    const { box, only } = setup()
    box.put(edit({ title: 'A', dueDate: '2026-01-02' }, { removed: ['order'] }))
    box.put(edit({ order: 5 }, { base: 9, removed: ['dueDate'] }))
    expect(box.entries.value).toHaveLength(1)
    expect(only()).toMatchObject({
      base: 3,
      changes: { title: 'A', order: 5 },
      removed: ['dueDate'],
    })
  })

  it('guarda só o que difere da conta, e nada quando nada mudou', () => {
    const { box, only } = setup()
    box.overlay(TASKS, [{ id: 't1', title: 'A', status: 'todo', version: 3 }])
    box.put(edit({ title: 'A', status: 'todo' }, { removed: ['order'] }))
    expect(box.entries.value).toEqual([])
    box.put(edit({ title: 'A', status: 'done' }))
    expect(only().changes).toEqual({ status: 'done' })
  })

  it('mostra o pendente por cima da conta, sem trocar a versão', () => {
    const { box } = setup()
    const stored = [{ id: 't1', title: 'A', order: 1, version: 3, updatedAt: '2025' }]
    box.put(edit({ title: 'B' }, { removed: ['order'] }))
    box.put(edit({ id: 't2', title: 'Nova', version: 0 }, { id: 't2', kind: 'create', base: 0 }))
    const shown = box.overlay(TASKS, stored)
    expect(shown.map((entry) => entry.title).sort()).toEqual(['B', 'Nova'])
    const first = shown.find((entry) => entry.id === 't1')!
    expect(first.version).toBe(3)
    expect('order' in first).toBe(false)
  })

  it('edição feita durante o envio continua na fila, sobre a versão nova', () => {
    const { box, only } = setup()
    box.put(edit({ title: 'A' }))
    const sent = only()
    box.put(edit({ title: 'B' }))
    box.settle(sent, 4)
    expect(only()).toMatchObject({ kind: 'update', base: 4, changes: { title: 'B' } })
    box.settle(only(), 5)
    expect(box.entries.value).toEqual([])
    // Uma nota aberta ainda cita a versão 3.
    expect(box.currentVersion(TASKS, 't1', 3)).toBe(5)
  })

  it('conflito não aparece como se valesse e bloqueia outra edição sem conexão', () => {
    const { box, only } = setup()
    const stored = [{ id: 't1', title: 'Conta', version: 4 }]
    box.put(edit({ title: 'Minha' }))
    box.save({ ...only(), status: 'conflict' })
    expect(box.overlay(TASKS, stored)).toEqual(stored)
    expect(() => box.put(edit({ title: 'Outra' }))).toThrow(/Decida antes/)
  })

  it('sem armazenamento, falha em vez de perder a alteração em silêncio', () => {
    const box = createOutbox(() => null)
    box.open('ana')
    expect(() => box.put(edit({ title: 'A' }))).toThrow()
  })

  it('o que a conta acabou de aceitar continua à vista até a leitura alcançar (LIFE-120)', () => {
    const { box, only } = setup()
    const path = 'workspaces/w/casaShopping'
    const item = (state: string, version: number) => ({ id: 'i1', name: 'Pão', state, version })
    const put = (write: Partial<NewWrite>) =>
      box.put(edit({}, { path, id: 'i1', lastWins: true, history: 'never', ...write }))
    const shown = (docs: Record<string, unknown>[]) =>
      box.overlay(path, docs).map(({ state, version }) => [state, version])

    put({ kind: 'create', base: 0, changes: item('to_buy', 0) })
    box.settle(only(), 0)
    expect(shown([])).toEqual([['to_buy', 0]])
    // Marcar antes de a leitura chegar parte da versão aceita.
    put({ base: 0, changes: { state: 'bought' } })
    expect(shown([])).toEqual([['bought', 0]])
    box.settle(only(), 1)
    expect(shown([item('to_buy', 0)])).toEqual([['bought', 1]])
    // Desmarcar logo em seguida não pode ser confundido com "nada mudou".
    put({ base: 1, changes: { state: 'to_buy' } })
    expect(only()).toMatchObject({ base: 1, changes: { state: 'to_buy' } })
    box.settle(only(), 2)
    expect(shown([item('to_buy', 2)])).toEqual([['to_buy', 2]])
    expect(shown([item('removed', 3)])).toEqual([['removed', 3]])
  })

  it('envia projetos antes das tarefas e criações antes de edições', () => {
    const write = (path: string, kind: 'create' | 'update', queuedAt: string) =>
      ({ path, kind, queuedAt }) as PendingWrite
    const order = [
      write(TASKS, 'update', '1'),
      write(TASKS, 'create', '2'),
      write('workspaces/w/projects', 'create', '3'),
    ].sort(sendOrder)
    expect(order.map((entry) => entry.queuedAt)).toEqual(['3', '2', '1'])
  })
})
