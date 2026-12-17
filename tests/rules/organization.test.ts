import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'

const rules = readFileSync(join(import.meta.dirname, '../../firestore.rules'), 'utf8')
const NOW = '2026-12-17T10:00:00.000Z'
const LATER = '2026-12-17T11:00:00.000Z'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lifeos-organization',
    firestore: { rules },
  })
})

afterAll(async () => {
  await env.cleanup()
})

/** Campos de controle comuns a todo registro de espaço. */
function control(workspaceId: string, id: string, by: string) {
  return {
    id,
    workspaceId,
    state: 'active',
    createdBy: by,
    updatedBy: by,
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
    schemaVersion: 1,
    searchKey: 'x',
    deletedAt: null,
  }
}

/** Campos de controle de registro pessoal (diário e documentos). */
function personalControl(owner: string, id: string) {
  return {
    id,
    ownerId: owner,
    state: 'active',
    createdBy: owner,
    updatedBy: owner,
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
    schemaVersion: 1,
    searchKey: 'x',
    deletedAt: null,
  }
}

function noteDoc(ws: string, id: string, by: string, overrides: Record<string, unknown> = {}) {
  return {
    ...control(ws, id, by),
    title: 'Ideias',
    body: '# Ideias\n\nTexto',
    tags: ['casa'],
    ...overrides,
  }
}

function collectionDoc(
  ws: string,
  id: string,
  by: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    ...control(ws, id, by),
    name: 'LPs',
    description: '',
    fields: [{ key: 'artista', label: 'Artista', type: 'text', options: [] }],
    ...overrides,
  }
}

function itemDoc(ws: string, id: string, by: string, overrides: Record<string, unknown> = {}) {
  return {
    ...control(ws, id, by),
    collectionId: 'c1',
    title: 'Abbey Road',
    values: { artista: 'The Beatles' },
    ...overrides,
  }
}

function journalDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    ...personalControl(owner, id),
    date: '2026-12-17',
    body: 'Dia bom.',
    ...overrides,
  }
}

function documentDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    ...personalControl(owner, id),
    title: 'CNH',
    category: 'conducao',
    issueDate: null,
    expiryDate: '2030-01-01',
    reminderDays: 30,
    holder: '',
    notes: '',
    ...overrides,
  }
}

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'workspaces/ws1'), {
      id: 'ws1',
      type: 'shared',
      name: 'Casa',
      ownerUid: 'alice',
    })
    await setDoc(doc(db, 'workspaces/ws1/members/alice'), { uid: 'alice', role: 'owner' })
    await setDoc(doc(db, 'workspaces/ws1/members/bob'), { uid: 'bob', role: 'editor' })
    await setDoc(doc(db, 'workspaces/ws1/members/carol'), { uid: 'carol', role: 'viewer' })
    await setDoc(doc(db, 'workspaces/ws1/collections/c1'), collectionDoc('ws1', 'c1', 'alice'))
    await setDoc(doc(db, 'workspaces/ws1/notes/n1'), noteDoc('ws1', 'n1', 'alice'))
    await setDoc(doc(db, 'workspaces/ws1/items/i1'), itemDoc('ws1', 'i1', 'alice'))
    await setDoc(doc(db, 'users/alice/journalEntries/j1'), journalDoc('alice', 'j1'))
    await setDoc(doc(db, 'users/alice/documents/d1'), documentDoc('alice', 'd1'))
  })
})

describe('notas (espaço)', () => {
  it('editor cria nota válida; leitor não cria', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(bob, 'workspaces/ws1/notes/n2'), noteDoc('ws1', 'n2', 'bob')))
    const carol = env.authenticatedContext('carol').firestore()
    await assertFails(setDoc(doc(carol, 'workspaces/ws1/notes/n3'), noteDoc('ws1', 'n3', 'carol')))
  })

  it('recusa mais de 10 etiquetas e corpo acima de 20 mil caracteres', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    const tags = Array.from({ length: 11 }, (_, i) => `t${i}`)
    await assertFails(
      setDoc(doc(bob, 'workspaces/ws1/notes/n2'), noteDoc('ws1', 'n2', 'bob', { tags })),
    )
    await assertFails(
      setDoc(
        doc(bob, 'workspaces/ws1/notes/n3'),
        noteDoc('ws1', 'n3', 'bob', { body: 'a'.repeat(20_001) }),
      ),
    )
  })

  it('não apaga nota fisicamente', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(deleteDoc(doc(alice, 'workspaces/ws1/notes/n1')))
  })

  it('leitor lê as notas do espaço', async () => {
    const carol = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDoc(doc(carol, 'workspaces/ws1/notes/n1')))
  })
})

describe('coleções e itens (espaço)', () => {
  it('item só entra numa coleção que existe no mesmo espaço', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(bob, 'workspaces/ws1/items/i2'), itemDoc('ws1', 'i2', 'bob')))
    await assertFails(
      setDoc(
        doc(bob, 'workspaces/ws1/items/i3'),
        itemDoc('ws1', 'i3', 'bob', { collectionId: 'nao-existe' }),
      ),
    )
  })

  it('recusa item com mais de 20 valores', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    const values = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`campo${i}`, 'x']))
    await assertFails(
      setDoc(doc(bob, 'workspaces/ws1/items/i2'), itemDoc('ws1', 'i2', 'bob', { values })),
    )
  })

  it('não permite trocar a coleção de um item existente', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), 'workspaces/ws1/collections/c2'),
        collectionDoc('ws1', 'c2', 'alice'),
      )
    })
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(bob, 'workspaces/ws1/items/i1'), {
        ...itemDoc('ws1', 'i1', 'bob', { collectionId: 'c2' }),
        version: 1,
        createdBy: 'alice',
      }),
    )
  })

  it('recusa coleção com mais de 20 campos', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    const fields = Array.from({ length: 21 }, (_, i) => ({
      key: `c${i}`,
      label: 'x',
      type: 'text',
      options: [],
    }))
    await assertFails(
      setDoc(
        doc(bob, 'workspaces/ws1/collections/c9'),
        collectionDoc('ws1', 'c9', 'bob', { fields }),
      ),
    )
  })
})

describe('diário privado', () => {
  it('dono cria e atualiza a própria entrada', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/journalEntries/j2'), journalDoc('alice', 'j2')),
    )
    await assertSucceeds(
      updateDoc(doc(alice, 'users/alice/journalEntries/j1'), {
        ...journalDoc('alice', 'j1', { body: 'Editado', updatedAt: LATER, updatedBy: 'alice' }),
        version: 1,
      }),
    )
  })

  it('outro usuário e outro espaço não leem o diário', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/journalEntries/j1')))
    const carol = env.authenticatedContext('carol').firestore()
    await assertFails(getDoc(doc(carol, 'users/alice/journalEntries/j1')))
  })

  it('ninguém grava entrada no diário de outro usuário, nem apaga a própria', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(setDoc(doc(bob, 'users/alice/journalEntries/j3'), journalDoc('bob', 'j3')))
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(deleteDoc(doc(alice, 'users/alice/journalEntries/j1')))
  })

  it('recusa data fora do formato civil', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/journalEntries/j4'),
        journalDoc('alice', 'j4', { date: '17/12/2026' }),
      ),
    )
  })
})

describe('documentos privados', () => {
  it('dono cria documento válido; outro usuário não lê', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(alice, 'users/alice/documents/d2'), documentDoc('alice', 'd2')))
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/documents/d1')))
  })

  it('recusa lembrete sem vencimento e categoria desconhecida', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/documents/d3'),
        documentDoc('alice', 'd3', { expiryDate: null, reminderDays: 10 }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/documents/d4'),
        documentDoc('alice', 'd4', { category: 'outra' }),
      ),
    )
  })

  it('não troca o dono de um documento existente', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      updateDoc(doc(alice, 'users/alice/documents/d1'), {
        ...documentDoc('bob', 'd1', { updatedBy: 'alice' }),
        version: 1,
      }),
    )
  })
})
