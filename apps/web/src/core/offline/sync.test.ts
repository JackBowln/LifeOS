import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

type Fields = Record<string, unknown>
const { account, refuse } = vi.hoisted(() => ({
  account: new Map<string, Record<string, unknown>>(),
  refuse: { on: false },
}))

vi.mock('@/core/firebase/firebase', () => ({ getFirebase: () => ({ db: {} }) }))
vi.mock('@/core/notes/note-recovery', async (original) => {
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size
    },
  }
  return { ...(await original<object>()), browserStorage: () => storage }
})
vi.mock('firebase/firestore', async (original) => ({
  ...(await original<object>()),
  doc: (_db: unknown, path: string, id: string) => `${path}/${id}`,
  runTransaction: async (_db: unknown, run: (transaction: unknown) => Promise<unknown>) => {
    if (refuse.on) throw Object.assign(new Error('não'), { code: 'permission-denied' })
    return run({
      get: async (ref: string) => ({ data: () => account.get(ref) }),
      set: (ref: string, data: Fields) => void account.set(ref, data),
      update: (ref: string, data: Fields) =>
        void account.set(ref, { ...account.get(ref), ...data }),
    })
  },
}))

import { useToastStore } from '@/core/ui/toast.store'
import { outbox, type NewWrite } from './outbox'
import { flushOutbox } from './sync'

const PATH = 'workspaces/w/casaShopping'
const KEY = `${PATH}/i1`
const item = (over: Fields = {}): Fields => ({
  id: 'i1',
  name: 'Pão',
  state: 'to_buy',
  createdBy: 'bia',
  createdAt: '1',
  updatedBy: 'bia',
  updatedAt: '1',
  version: 0,
  ...over,
})
const put = (changes: Fields, over: Partial<NewWrite> = {}) =>
  outbox.put({
    path: PATH,
    id: 'i1',
    uid: 'ana',
    kind: 'update',
    base: 0,
    changes,
    removed: [],
    at: '9',
    history: 'never',
    lastWins: true,
    ...over,
  })

describe('envio da lista de compras (LIFE-120)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    account.clear()
    refuse.on = false
    outbox.close()
    outbox.open('ana')
    outbox.clear('ana')
  })

  it('item novo nasce no estado em que estiver; os outros tipos nascem ativos', async () => {
    put(item({ createdBy: 'ana', state: 'to_buy' }), { kind: 'create' })
    await flushOutbox()
    expect(account.get(KEY)).toMatchObject({ state: 'to_buy', version: 0 })

    put(item({ state: 'archived' }), {
      kind: 'create',
      path: 'workspaces/w/inboxItems',
      lastWins: undefined,
    })
    await flushOutbox()
    expect(account.get('workspaces/w/inboxItems/i1')).toMatchObject({
      state: 'archived',
      version: 1,
    })
  })

  it('vale a última marcação, sem conflito', async () => {
    account.set(KEY, item({ state: 'to_buy', version: 4 }))
    put({ state: 'bought' }, { base: 2 })
    await flushOutbox()
    expect(account.get(KEY)).toMatchObject({ state: 'bought', version: 5, updatedBy: 'ana' })
    expect(outbox.entries.value).toEqual([])
  })

  it('não traz de volta o que outra pessoa removeu, mas Desfazer funciona', async () => {
    account.set(KEY, item({ state: 'removed', version: 3 }))
    put({ state: 'bought' }, { base: 2 })
    await flushOutbox()
    expect(account.get(KEY)).toMatchObject({ state: 'removed', version: 3 })
    expect(outbox.entries.value).toEqual([])

    put({ state: 'to_buy' }, { base: 3 })
    await flushOutbox()
    expect(account.get(KEY)).toMatchObject({ state: 'to_buy', version: 4 })
  })

  it('dois aparelhos criando o mesmo registro mantêm a autoria do primeiro', async () => {
    account.set(KEY, item())
    put(item({ name: 'Mercado', createdBy: 'ana', createdAt: '8' }), { kind: 'create' })
    await flushOutbox()
    expect(account.get(KEY)).toMatchObject({ name: 'Mercado', createdBy: 'bia', createdAt: '1' })
  })

  it('recusado: sai da lista, e o aviso diz qual foi', async () => {
    refuse.on = true
    put(item({ createdBy: 'ana' }), { kind: 'create' })
    await flushOutbox()
    expect(outbox.overlay(PATH, [])).toEqual([])
    expect(useToastStore().current).toMatchObject({
      text: 'Item da lista: Pão não foi gravado.',
      failed: true,
    })
    expect(outbox.entries.value[0]!.status).toBe('refused')
  })
})
