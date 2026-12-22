import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore'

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
