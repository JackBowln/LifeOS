import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'

const rules = readFileSync(join(import.meta.dirname, '../../firestore.rules'), 'utf8')
const NOW = '2026-12-22T10:00:00.000Z'

let env: RulesTestEnvironment

function personDoc(id: string, by: string, name = 'Ana') {
  return {
    id,
    workspaceId: 'ws1',
    name,
    active: true,
    schemaVersion: 1,
    createdBy: by,
    updatedBy: by,
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
  }
}

function itemDoc(id: string, by: string) {
  return {
    id,
    workspaceId: 'ws1',
    name: 'Pão',
    qty: '2',
    state: 'to_buy',
    schemaVersion: 1,
    createdBy: by,
    updatedBy: by,
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
  }
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-lifeos-casa', firestore: { rules } })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'workspaces/ws1/members/alice'), { uid: 'alice', role: 'owner' })
    await setDoc(doc(db, 'workspaces/ws1/members/bob'), { uid: 'bob', role: 'editor' })
    await setDoc(doc(db, 'workspaces/ws1/members/carol'), { uid: 'carol', role: 'viewer' })
    await setDoc(doc(db, 'workspaces/ws1/casaPurchases/p1'), { id: 'p1', workspaceId: 'ws1' })
  })
})

describe('Casa — pessoas e lista (escrita por owner e editor)', () => {
  it('editor cria pessoa válida', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), personDoc('a1', 'bob')))
  })

  it('leitor (viewer) não cria pessoa nem item', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), personDoc('a1', 'carol')))
    await assertFails(setDoc(doc(db, 'workspaces/ws1/casaShopping/i1'), itemDoc('i1', 'carol')))
  })

  it('não membro não lê nem escreve', async () => {
    const db = env.authenticatedContext('mallory').firestore()
    await assertFails(getDocs(collection(db, 'workspaces/ws1/casaPeople')))
    await assertFails(setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), personDoc('a1', 'mallory')))
  })

  it('pessoa com nome vazio, id diferente do caminho ou campo extra é recusada', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), { ...personDoc('a1', 'bob'), name: '' }),
    )
    await assertFails(setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), personDoc('outro', 'bob')))
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), { ...personDoc('a1', 'bob'), extra: 1 }),
    )
  })

  it('atualização exige versão +1 e preserva autoria', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), personDoc('a1', 'bob')))
    await assertSucceeds(
      updateDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), { name: 'Ana Maria', version: 1 }),
    )
    await assertFails(updateDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), { name: 'X', version: 5 }))
  })

  it('exclusão física é negada (remover é mudar estado)', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(db, 'workspaces/ws1/casaShopping/i1'), itemDoc('i1', 'bob')))
    await assertFails(deleteDoc(doc(db, 'workspaces/ws1/casaShopping/i1')))
  })

  it('item de lista com estado inválido é recusado', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/casaShopping/i2'), {
        ...itemDoc('i2', 'bob'),
        state: 'sugerido',
      }),
    )
  })
})

describe('Casa — várias listas de compras (LIFE-120)', () => {
  const LISTS = 'workspaces/ws1/casaShoppingLists'
  const ITEMS = 'workspaces/ws1/casaShopping'
  const list = (id: string, by: string, over: Record<string, unknown> = {}) => ({
    id,
    workspaceId: 'ws1',
    name: 'Farmácia',
    state: 'active',
    schemaVersion: 1,
    createdBy: by,
    updatedBy: by,
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
    ...over,
  })

  it('editor cria, renomeia e remove; leitor só lê; não membro nem lê', async () => {
    const editor = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(editor, `${LISTS}/l1`), list('l1', 'bob')))
    await assertSucceeds(updateDoc(doc(editor, `${LISTS}/l1`), { name: 'Feira', version: 1 }))
    await assertFails(updateDoc(doc(editor, `${LISTS}/l1`), { name: 'Outra', version: 1 }))
    await assertSucceeds(updateDoc(doc(editor, `${LISTS}/l1`), { state: 'removed', version: 2 }))
    await assertFails(deleteDoc(doc(editor, `${LISTS}/l1`)))
    const viewer = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDocs(collection(viewer, LISTS)))
    await assertFails(setDoc(doc(viewer, `${LISTS}/l2`), list('l2', 'carol')))
    await assertFails(updateDoc(doc(viewer, `${LISTS}/l1`), { state: 'active', version: 3 }))
    const stranger = env.authenticatedContext('mallory').firestore()
    await assertFails(getDocs(collection(stranger, LISTS)))
  })

  it('recusa formato errado e a remoção da lista fixa', async () => {
    const db = env.authenticatedContext('bob').firestore()
    const tries: Record<string, unknown>[] = [
      { name: '' },
      { name: 'x'.repeat(61) },
      { state: 'archived' },
      { extra: 1 },
      { version: 1 },
      { createdBy: 'alice' },
    ]
    for (const over of tries)
      await assertFails(setDoc(doc(db, `${LISTS}/l1`), list('l1', 'bob', over)))
    await assertSucceeds(setDoc(doc(db, `${LISTS}/compras`), list('compras', 'bob')))
    await assertFails(updateDoc(doc(db, `${LISTS}/compras`), { state: 'removed', version: 1 }))
  })

  it('item aceita lista válida e não a perde numa gravação de aba antiga', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(setDoc(doc(db, `${ITEMS}/i1`), { ...itemDoc('i1', 'bob'), listId: 'a/b' }))
    await assertFails(setDoc(doc(db, `${ITEMS}/i1`), { ...itemDoc('i1', 'bob'), listId: 7 }))
    await assertSucceeds(setDoc(doc(db, `${ITEMS}/i1`), { ...itemDoc('i1', 'bob'), listId: 'l1' }))
    await assertFails(
      setDoc(doc(db, `${ITEMS}/i1`), { ...itemDoc('i1', 'bob'), state: 'bought', version: 1 }),
    )
    await assertSucceeds(updateDoc(doc(db, `${ITEMS}/i1`), { state: 'bought', version: 1 }))
  })
})

describe('Casa — casais e grupos (LIFE-12)', () => {
  const PATH = 'workspaces/ws1/casaGroups'
  const group = (by: string, over: Record<string, unknown> = {}) => ({
    ...personDoc('g1', by, 'Ana e Bruno'),
    kind: 'couple',
    memberIds: ['ana', 'bruno'],
    ...over,
  })

  it('editor cria, altera e desativa; leitor só lê; não membro nem lê', async () => {
    const editor = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(editor, `${PATH}/g1`), group('bob')))
    await assertSucceeds(
      updateDoc(doc(editor, `${PATH}/g1`), { memberIds: ['ana', 'carla'], version: 1 }),
    )
    await assertSucceeds(updateDoc(doc(editor, `${PATH}/g1`), { active: false, version: 2 }))
    await assertFails(updateDoc(doc(editor, `${PATH}/g1`), { name: 'Outro', version: 2 }))
    await assertFails(deleteDoc(doc(editor, `${PATH}/g1`)))

    const viewer = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDocs(collection(viewer, PATH)))
    await assertFails(updateDoc(doc(viewer, `${PATH}/g1`), { name: 'Outro', version: 3 }))

    const outsider = env.authenticatedContext('mallory').firestore()
    await assertFails(getDocs(collection(outsider, PATH)))
    await assertFails(setDoc(doc(outsider, `${PATH}/g1`), group('mallory')))
  })

  it('recusa casal de uma pessoa, membro repetido, gente demais, tipo e campo desconhecidos', async () => {
    const db = env.authenticatedContext('bob').firestore()
    for (const over of [
      { memberIds: ['ana'] },
      { memberIds: ['ana', 'ana'] },
      { memberIds: Array.from({ length: 21 }, (_, i) => `p${i}`) },
      { memberIds: 'ana' },
      { kind: 'group', memberIds: [] },
      { kind: 'andar' },
      { extra: 1 },
    ]) {
      await assertFails(setDoc(doc(db, `${PATH}/g1`), group('bob', over)))
    }
    await assertSucceeds(
      setDoc(doc(db, `${PATH}/g1`), group('bob', { kind: 'group', memberIds: ['ana'] })),
    )
  })
})

describe('Casa — produtos e estoque (LIFE-14)', () => {
  const PRODUCTS = 'workspaces/ws1/casaProducts'
  const ENTRIES = 'workspaces/ws1/casaStockEntries'
  const product = (id: string, by: string, over: Record<string, unknown> = {}) => ({
    ...personDoc(id, by, 'Arroz'),
    unit: 'kg',
    qty: 1.5,
    minQty: null,
    location: 'pantry',
    ...over,
  })
  const entry = (by: string, over: Record<string, unknown> = {}) => ({
    id: 'p1',
    workspaceId: 'ws1',
    schemaVersion: 1,
    createdBy: by,
    createdAt: NOW,
    ...over,
  })

  it('editor cria e altera com versão +1; leitor só lê; não membro nem lê', async () => {
    const editor = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(editor, `${PRODUCTS}/a`), product('a', 'bob')))
    const extras = { expiryDate: '2027-02-10', category: 'Grãos', brand: 'Boa', personId: 'ana' }
    await assertSucceeds(setDoc(doc(editor, `${PRODUCTS}/b`), product('b', 'bob', extras)))
    await assertSucceeds(
      updateDoc(doc(editor, `${PRODUCTS}/b`), { expiryDate: null, personId: null, version: 1 }),
    )
    await assertSucceeds(updateDoc(doc(editor, `${PRODUCTS}/a`), { qty: 3, version: 1 }))
    await assertFails(updateDoc(doc(editor, `${PRODUCTS}/a`), { qty: 9, version: 1 }))
    await assertFails(deleteDoc(doc(editor, `${PRODUCTS}/a`)))
    const viewer = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDocs(collection(viewer, PRODUCTS)))
    await assertFails(updateDoc(doc(viewer, `${PRODUCTS}/a`), { qty: 0, version: 2 }))
    await assertFails(setDoc(doc(viewer, `${ENTRIES}/p1`), entry('carol')))
    const outsider = env.authenticatedContext('mallory').firestore()
    await assertFails(getDocs(collection(outsider, PRODUCTS)))
    await assertFails(getDocs(collection(outsider, ENTRIES)))
  })

  it('recusa quantidade negativa, texto, unidade, local e campo desconhecidos', async () => {
    const db = env.authenticatedContext('bob').firestore()
    for (const over of [
      { qty: -1 },
      { qty: '2' },
      { qty: 1_000_001 },
      { minQty: -1 },
      { unit: 'saco' },
      { location: 'quintal' },
      { expiryDate: '10/02/2027' },
      { category: '' },
      { brand: 'a'.repeat(61) },
      { personId: 1 },
      { extra: 1 },
    ]) {
      await assertFails(setDoc(doc(db, `${PRODUCTS}/a`), product('a', 'bob', over)))
    }
  })

  it('compra de 50 itens entra uma vez só: repetir recusa o lote inteiro', async () => {
    const db = env.authenticatedContext('bob').firestore()
    const send = (prefix: string) => {
      const batch = writeBatch(db)
      for (let i = 0; i < 50; i += 1) {
        batch.set(doc(db, `${PRODUCTS}/${prefix}${i}`), product(`${prefix}${i}`, 'bob'))
      }
      batch.set(doc(db, `${ENTRIES}/p1`), entry('bob'))
      return batch.commit()
    }
    await assertSucceeds(send('a'))
    await assertFails(send('b'))
    await assertFails(deleteDoc(doc(db, `${ENTRIES}/p1`)))
  })

  it('marca exige compra existente e autoria própria', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(setDoc(doc(db, `${ENTRIES}/p9`), entry('bob', { id: 'p9' })))
    await assertFails(setDoc(doc(db, `${ENTRIES}/p1`), entry('alice')))
    await assertFails(setDoc(doc(db, `${ENTRIES}/p1`), entry('bob', { extra: 1 })))
  })
})

describe('Casa — cardápio (LIFE-63)', () => {
  const MENUS = 'workspaces/ws1/casaMenus'
  const SENDS = 'workspaces/ws1/casaMenuSends'
  const WEEK = '2026-12-21'
  const menu = (by: string, over: Record<string, unknown> = {}) => {
    const meta: Record<string, unknown> = personDoc(WEEK, by)
    delete meta.name
    delete meta.active
    const days = Array.from({ length: 7 }, () => ({ dish: 'Sopa', note: '' }))
    return { ...meta, days, ingredients: 'Batata: 2 kg', prep: '', ...over }
  }

  it('editor cria e altera com versão +1; leitor só lê; não membro nem lê', async () => {
    const editor = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(editor, `${MENUS}/${WEEK}`), menu('bob')))
    await assertSucceeds(updateDoc(doc(editor, `${MENUS}/${WEEK}`), { prep: 'x', version: 1 }))
    await assertFails(updateDoc(doc(editor, `${MENUS}/${WEEK}`), { prep: 'y', version: 1 }))
    await assertFails(setDoc(doc(editor, `${MENUS}/${WEEK}`), menu('bob')))
    await assertFails(deleteDoc(doc(editor, `${MENUS}/${WEEK}`)))
    // Baixa de um prato feito: uma marca por dia, só de um cardápio que existe (LIFE-84).
    const take = (id: string) =>
      setDoc(doc(editor, `workspaces/ws1/casaStockEntries/${id}`), {
        id,
        workspaceId: 'ws1',
        schemaVersion: 1,
        createdBy: 'bob',
        createdAt: NOW,
      })
    await assertSucceeds(take(`cardapio_${WEEK}_0`))
    await assertFails(take(`cardapio_${WEEK}_0`))
    await assertSucceeds(take(`cardapio_${WEEK}_6`))
    await assertFails(take(`cardapio_${WEEK}_7`))
    await assertFails(take('cardapio_2020-01-06_0'))
    const viewer = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDocs(collection(viewer, MENUS)))
    await assertFails(updateDoc(doc(viewer, `${MENUS}/${WEEK}`), { prep: 'z', version: 2 }))
    const outsider = env.authenticatedContext('mallory').firestore()
    await assertFails(getDocs(collection(outsider, MENUS)))
    await assertFails(getDocs(collection(outsider, SENDS)))
  })

  it('recusa semana, dias e campos fora do formato', async () => {
    const db = env.authenticatedContext('bob').firestore()
    const days = menu('bob').days as { dish: unknown; note: string }[]
    for (const over of [
      { days: days.slice(1) },
      { days: [...days.slice(1), { dish: 1, note: '' }] },
      { days: [...days.slice(1), { dish: 'x'.repeat(121), note: '' }] },
      { days: [...days.slice(1), { dish: '', note: '', extra: 1 }] },
      { ingredients: 'x'.repeat(4001) },
      { prep: null },
      { extra: 1 },
    ]) {
      await assertFails(setDoc(doc(db, `${MENUS}/${WEEK}`), menu('bob', over)))
    }
    await assertFails(setDoc(doc(db, `${MENUS}/semana`), menu('bob', { id: 'semana' })))
  })

  it('o registro de envios só é escrito pelo servidor', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertSucceeds(getDocs(collection(db, SENDS)))
    await assertFails(setDoc(doc(db, `${SENDS}/s1`), { id: 's1', workspaceId: 'ws1' }))
  })
})

describe('Casa — orçamentos (LIFE-16)', () => {
  const ref = (uid: string, id = 'EUR-groceries') =>
    doc(env.authenticatedContext(uid).firestore(), `workspaces/ws1/casaBudgets/${id}`)
  const budget = (by: string, over: Record<string, unknown> = {}) => {
    const meta: Record<string, unknown> = personDoc('EUR-groceries', by)
    delete meta.name
    return { ...meta, category: 'groceries', currency: 'EUR', cents: 40000, ...over }
  }

  it('editor cria e altera; leitor só vê; de fora, nada; ninguém apaga', async () => {
    await assertFails(setDoc(ref('carol'), budget('carol')))
    await assertSucceeds(setDoc(ref('bob'), budget('bob')))
    await assertSucceeds(getDoc(ref('carol')))
    await assertFails(getDoc(ref('mallory')))
    await assertFails(updateDoc(ref('carol'), { cents: 1, updatedBy: 'carol', version: 1 }))
    await assertFails(updateDoc(ref('alice'), { cents: 50000, updatedBy: 'alice', version: 2 }))
    await assertSucceeds(updateDoc(ref('alice'), { cents: 50000, updatedBy: 'alice', version: 1 }))
    await assertFails(deleteDoc(ref('alice')))
  })

  it('recusa valor inválido, categoria desconhecida e id que não é o par moeda-categoria', async () => {
    for (const over of [
      { cents: 0 },
      { cents: 1.5 },
      { category: 'inventada' },
      { currency: 'USD' },
      { extra: 1 },
    ]) {
      await assertFails(setDoc(ref('bob'), budget('bob', over)))
    }
    await assertFails(setDoc(ref('bob', 'outro'), budget('bob', { id: 'outro' })))
  })
})

describe('Casa — acordos (LIFE-15)', () => {
  const AGREEMENTS = 'workspaces/ws1/casaAgreements'
  const dbOf = (uid: string) => env.authenticatedContext(uid).firestore()
  const agreement = (by: string, participantUids: string[], over: Record<string, unknown> = {}) => {
    const meta: Record<string, unknown> = personDoc('a', by)
    delete meta.name
    return { ...meta, text: 'Silêncio', date: '2026-12-01', participantUids, history: [], ...over }
  }
  const mine = (uid: string) =>
    getDocs(
      query(collection(dbOf(uid), AGREEMENTS), where('participantUids', 'array-contains', uid)),
    )

  it('só participantes leem, nem o dono do espaço escapa', async () => {
    const ref = (uid: string) => doc(dbOf(uid), `${AGREEMENTS}/a`)
    await assertSucceeds(setDoc(ref('bob'), agreement('bob', ['bob', 'carol'])))
    await assertSucceeds(getDoc(ref('bob')))
    await assertSucceeds(getDoc(ref('carol')))
    await assertFails(getDoc(ref('alice')))
    await assertFails(updateDoc(ref('alice'), { active: false, updatedBy: 'alice', version: 1 }))
    await assertFails(
      setDoc(ref('alice'), agreement('bob', ['alice'], { updatedBy: 'alice', version: 1 })),
    )
    // Sem o filtro por participante, a consulta inteira é recusada.
    await assertFails(getDocs(collection(dbOf('bob'), AGREEMENTS)))
    expect((await assertSucceeds(mine('bob'))).size).toBe(1)
    expect((await assertSucceeds(mine('alice'))).size).toBe(0)
    // Quem saiu do espaço não lê, mesmo que ainda esteja na lista.
    await env.withSecurityRulesDisabled((ctx) =>
      deleteDoc(doc(ctx.firestore(), 'workspaces/ws1/members/carol')),
    )
    await assertFails(getDoc(ref('carol')))
  })

  it('outro editor que participa pode alterar e incluir gente, mas não sair calado', async () => {
    const ref = (uid: string) => doc(dbOf(uid), `${AGREEMENTS}/a`)
    await assertSucceeds(setDoc(ref('bob'), agreement('bob', ['bob', 'alice'])))
    const change = (participantUids: string[]) =>
      updateDoc(ref('alice'), { participantUids, updatedBy: 'alice', version: 1 })
    await assertFails(change(['bob']))
    await assertSucceeds(change(['alice', 'bob', 'carol']))
    await assertSucceeds(getDoc(ref('carol')))
  })

  it('leitor vê, mas não altera; ninguém apaga', async () => {
    const ref = (uid: string) => doc(dbOf(uid), `${AGREEMENTS}/a`)
    await assertSucceeds(setDoc(ref('bob'), agreement('bob', ['bob', 'carol'])))
    await assertFails(updateDoc(ref('carol'), { active: false, updatedBy: 'carol', version: 1 }))
    await assertFails(deleteDoc(ref('bob')))
    await assertSucceeds(updateDoc(ref('bob'), { active: false, version: 1 }))
  })

  it('mudar texto ou data guarda a versão anterior, e o histórico não se reescreve', async () => {
    const ref = doc(dbOf('bob'), `${AGREEMENTS}/a`)
    await assertSucceeds(setDoc(ref, agreement('bob', ['bob'])))
    const old = { text: 'Silêncio', date: '2026-12-01' }
    await assertFails(updateDoc(ref, { text: 'Novo', version: 1 }))
    await assertFails(
      updateDoc(ref, { text: 'Novo', history: [{ ...old, text: 'Outro' }], version: 1 }),
    )
    await assertSucceeds(updateDoc(ref, { text: 'Novo', history: [old], version: 1 }))
    await assertFails(updateDoc(ref, { history: [], version: 2 }))
    await assertSucceeds(updateDoc(ref, { active: false, version: 2 }))
  })

  it('recusa acordo sem quem grava, repetido, com histórico inventado ou fora do formato', async () => {
    const ref = doc(dbOf('bob'), `${AGREEMENTS}/a`)
    for (const value of [
      agreement('bob', ['alice']),
      agreement('bob', ['bob', 'bob']),
      agreement('bob', ['bob'], { history: [{ text: 'x', date: '2026-01-01' }] }),
      agreement('bob', ['bob'], { text: '' }),
      agreement('bob', ['bob'], { text: 'x'.repeat(2001) }),
      agreement('bob', ['bob'], { date: 'ontem' }),
      agreement('bob', ['bob'], { extra: 1 }),
    ]) {
      await assertFails(setDoc(ref, value))
    }
  })
})

describe('Casa — compras e acertos (só leitura para o cliente)', () => {
  it('membros leem compras e acertos', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDocs(collection(db, 'workspaces/ws1/casaPurchases')))
  })

  it('ninguém grava compra nem acerto pelo cliente, nem o owner', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/casaPurchases/p2'), { id: 'p2' }))
    await assertFails(updateDoc(doc(db, 'workspaces/ws1/casaPurchases/p1'), { totalCents: 1 }))
    await assertFails(setDoc(doc(db, 'workspaces/ws1/casaSettlements/s1'), { id: 's1' }))
  })
})

describe('Casa — vínculo pessoa e conta (ADR-089)', () => {
  const link = (personId: string, uid: string) => ({
    personId,
    workspaceId: 'ws1',
    uid,
    linkedAt: NOW,
    schemaVersion: 1,
  })
  const PATH = 'workspaces/ws1/casaPersonLinks'

  it('ninguém grava vínculo pelo cliente: nem de outra conta, nem da própria, nem o dono', async () => {
    for (const uid of ['alice', 'bob', 'carol', 'mallory']) {
      const db = env.authenticatedContext(uid).firestore()
      await assertFails(setDoc(doc(db, `${PATH}/a1`), link('a1', 'bob')))
      await assertFails(setDoc(doc(db, `${PATH}/a1`), link('a1', uid)))
    }
  })

  it('vínculo existente não pode ser trocado para outra conta nem apagado pelo cliente', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${PATH}/a1`), link('a1', 'bob'))
    })
    for (const uid of ['alice', 'bob', 'carol']) {
      const db = env.authenticatedContext(uid).firestore()
      await assertFails(updateDoc(doc(db, `${PATH}/a1`), { uid }))
      await assertFails(deleteDoc(doc(db, `${PATH}/a1`)))
      await assertSucceeds(getDocs(collection(db, PATH)))
    }
    const outsider = env.authenticatedContext('mallory').firestore()
    await assertFails(getDocs(collection(outsider, PATH)))
  })

  it('o cadastro da pessoa não aceita conta dentro dele', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/casaPeople/a1'), { ...personDoc('a1', 'bob'), uid: 'alice' }),
    )
  })
})
