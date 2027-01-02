import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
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
  setDoc,
  updateDoc,
  writeBatch,
  query,
  where,
} from 'firebase/firestore'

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

function habitDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    ...personalControl(owner, id),
    name: 'Ler',
    kind: 'numeric',
    unit: 'páginas',
    target: 10,
    weekdays: [1, 2, 3, 4, 5],
    ...overrides,
  }
}

function applicationDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    ...personalControl(owner, id),
    company: 'Acme',
    role: 'Dev frontend',
    url: '',
    location: '',
    workModel: 'remoto',
    salaryText: '',
    contact: '',
    stage: 'aplicada',
    appliedAt: '2026-12-10',
    lastContactAt: null,
    notes: '',
    ...overrides,
  }
}

function checkinDoc(
  owner: string,
  habitId: string,
  date: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id: `${habitId}_${date}`,
    ownerId: owner,
    habitId,
    date,
    status: 'feito',
    value: 10,
    schemaVersion: 1,
    updatedAt: NOW,
    updatedBy: owner,
    ...overrides,
  }
}

function focusDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    ...personalControl(owner, id),
    kind: 'focus',
    status: 'running',
    subject: 'Relatório',
    plannedMinutes: 25,
    startedAt: NOW,
    runningSince: NOW,
    elapsedSeconds: 0,
    endedAt: null,
    adjustments: [],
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
    await setDoc(doc(db, 'users/alice/habits/h1'), habitDoc('alice', 'h1'))
    await setDoc(
      doc(db, 'users/alice/habitCheckins/h1_2026-12-16'),
      checkinDoc('alice', 'h1', '2026-12-16'),
    )
    await setDoc(doc(db, 'users/alice/focusSessions/f1'), focusDoc('alice', 'f1'))
    await setDoc(
      doc(db, 'users/alice/focusSessions/f2'),
      focusDoc('alice', 'f2', {
        status: 'completed',
        runningSince: null,
        elapsedSeconds: 1500,
        endedAt: NOW,
        adjustments: [{ at: NOW, seconds: 60, reason: 'Ajuste' }],
      }),
    )
  })
})

describe('notas (espaço)', () => {
  it('editor cria nota válida; leitor não cria', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(bob, 'workspaces/ws1/notes/n2'), noteDoc('ws1', 'n2', 'bob')))
    const carol = env.authenticatedContext('carol').firestore()
    await assertFails(setDoc(doc(carol, 'workspaces/ws1/notes/n3'), noteDoc('ws1', 'n3', 'carol')))
  })

  it('histórico: só cópia fiel da versão gravada, no mesmo lote da edição (LIFE-17)', async () => {
    const at = (uid: string, version = '0') =>
      doc(env.authenticatedContext(uid).firestore(), `workspaces/ws1/notes/n1/history/${version}`)
    const { title, body, tags, updatedBy, updatedAt } = noteDoc('ws1', 'n1', 'alice') as Record<
      string,
      unknown
    >
    const copy = { version: 0, title, body, tags, updatedBy, updatedAt }
    for (const over of [
      { title: 'Outro' },
      { body: 'inventado' },
      { tags: ['outra'] },
      { updatedBy: 'bob' },
      { updatedAt: '2020-01-01T00:00:00.000Z' },
      { version: 1 },
      { extra: 1 },
    ]) {
      await assertFails(setDoc(at('bob'), { ...copy, ...over }))
    }
    await assertFails(setDoc(at('bob', '7'), copy))
    await assertFails(setDoc(at('carol'), copy))
    await assertFails(setDoc(at('mallory'), copy))

    const db = env.authenticatedContext('bob').firestore()
    const batch = writeBatch(db)
    batch.set(doc(db, 'workspaces/ws1/notes/n1/history/0'), copy)
    batch.update(doc(db, 'workspaces/ws1/notes/n1'), { body: 'novo', updatedBy: 'bob', version: 1 })
    await assertSucceeds(batch.commit())

    await assertSucceeds(getDoc(at('carol')))
    await assertFails(getDoc(at('mallory')))
    // A nota já está na versão 1: a versão 0 não pode mais ser escrita, trocada nem apagada.
    await assertFails(setDoc(at('bob'), copy))
    await assertFails(updateDoc(at('alice'), { body: 'x' }))
    await assertFails(deleteDoc(at('alice')))
  })

  it('título vazio: aceito com texto, recusado sem texto, em nota nova e na edição (LIFE-21)', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    const create = (id: string, over: Record<string, unknown>) =>
      setDoc(doc(bob, `workspaces/ws1/notes/${id}`), noteDoc('ws1', id, 'bob', over))
    await assertSucceeds(create('n2', { title: '' }))
    await assertSucceeds(create('n3', { body: '' }))
    await assertFails(create('n4', { title: '', body: '' }))
    await assertFails(create('n5', { title: null }))
    await assertFails(create('n6', { title: 'a'.repeat(201) }))

    const n1 = doc(bob, 'workspaces/ws1/notes/n1')
    await assertFails(updateDoc(n1, { title: '', body: '', updatedBy: 'bob', version: 1 }))
    await assertSucceeds(updateDoc(n1, { title: '', updatedBy: 'bob', version: 1 }))

    const carol = env.authenticatedContext('carol').firestore()
    await assertFails(
      setDoc(doc(carol, 'workspaces/ws1/notes/n7'), noteDoc('ws1', 'n7', 'carol', { title: '' })),
    )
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

  it('leitor lê os itens do espaço, mas não cria, edita nem apaga (importação inclusa)', async () => {
    const carol = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDoc(doc(carol, 'workspaces/ws1/items/i1')))
    await assertFails(setDoc(doc(carol, 'workspaces/ws1/items/i4'), itemDoc('ws1', 'i4', 'carol')))
    await assertFails(updateDoc(doc(carol, 'workspaces/ws1/items/i1'), { title: 'Outro' }))
    await assertFails(deleteDoc(doc(carol, 'workspaces/ws1/items/i1')))
  })

  it('aceita a garantia do item e recusa a que foge do formato (ADR-169)', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    const warranty = { expiryDate: '2028-01-31', reminderDays: 30, receipts: [] }
    const gravar = (id: string, value: unknown) =>
      setDoc(doc(bob, `workspaces/ws1/items/${id}`), itemDoc('ws1', id, 'bob', { warranty: value }))
    await assertSucceeds(gravar('g1', warranty))
    await assertSucceeds(gravar('g2', { ...warranty, reminderDays: null }))
    await assertSucceeds(gravar('g3', null))
    for (const invalida of [
      'sim',
      { ...warranty, expiryDate: '31/01/2028' },
      { ...warranty, reminderDays: 366 },
      { ...warranty, receipts: 'recibo.pdf' },
      { ...warranty, loja: 'x' },
      { expiryDate: '2028-01-31' },
    ])
      await assertFails(gravar('g4', invalida))
    await assertSucceeds(
      getDocs(
        query(collection(bob, 'workspaces/ws1/items'), where('warranty.expiryDate', '>=', '0000')),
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

  it('move item para outra coleção do mesmo espaço, sem trocar quem criou', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), 'workspaces/ws1/collections/c2'),
        collectionDoc('ws1', 'c2', 'alice'),
      )
    })
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      updateDoc(doc(bob, 'workspaces/ws1/items/i1'), {
        ...itemDoc('ws1', 'i1', 'bob', { collectionId: 'c2' }),
        version: 1,
        createdBy: 'alice',
      }),
    )
  })

  it('recusa mover item para coleção que não existe', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(bob, 'workspaces/ws1/items/i1'), {
        ...itemDoc('ws1', 'i1', 'bob', { collectionId: 'nao-existe' }),
        version: 1,
        createdBy: 'alice',
      }),
    )
  })

  it('aceita item avulso (sem coleção) e recusa mais de 10 fotos', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      setDoc(
        doc(bob, 'workspaces/ws1/items/avulso'),
        itemDoc('ws1', 'avulso', 'bob', {
          collectionId: null,
          values: {},
          photos: [{ id: 'a1' }],
        }),
      ),
    )
    await assertFails(
      setDoc(
        doc(bob, 'workspaces/ws1/items/muitas-fotos'),
        itemDoc('ws1', 'muitas-fotos', 'bob', {
          collectionId: null,
          values: {},
          photos: Array.from({ length: 11 }, (_, i) => ({ id: `a${i}` })),
        }),
      ),
    )
  })

  it('item aceita o número do lançamento do Discogs e recusa outro formato', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    const save = (id: string, discogsId: unknown) =>
      setDoc(
        doc(bob, `workspaces/ws1/items/${id}`),
        itemDoc('ws1', id, 'bob', { collectionId: null, values: {}, discogsId }),
      )
    await assertSucceeds(save('disco', 249504))
    await assertSucceeds(save('disco-sem-origem', null))
    await assertFails(save('disco-texto', 'https://exemplo.com'))
    await assertFails(save('disco-zero', 0))
  })

  it('item aceita até 20 relacionados; leitor não relaciona', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    const save = (id: string, relatedIds: unknown) =>
      setDoc(
        doc(bob, `workspaces/ws1/items/${id}`),
        itemDoc('ws1', id, 'bob', { collectionId: null, values: {}, relatedIds }),
      )
    const ids = Array.from({ length: 21 }, (_, i) => `i${i}`)
    await assertSucceeds(save('ligado', ids.slice(0, 20)))
    await assertFails(save('ligado-demais', ids))
    await assertFails(save('ligado-texto', 'i1'))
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

describe('hábitos privados (ADR-045)', () => {
  it('dono cria hábito válido; outro usuário não lê nem grava', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(alice, 'users/alice/habits/h2'), habitDoc('alice', 'h2')))
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/habits/h1')))
    await assertFails(setDoc(doc(bob, 'users/alice/habits/h3'), habitDoc('bob', 'h3')))
  })

  it('recusa binário com meta diferente de 1, dias fora de 0 a 6 e tipo desconhecido', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/habits/h4'),
        habitDoc('alice', 'h4', { kind: 'binary', target: 5 }),
      ),
    )
    await assertFails(
      setDoc(doc(alice, 'users/alice/habits/h5'), habitDoc('alice', 'h5', { weekdays: [1, 7] })),
    )
    await assertFails(
      setDoc(doc(alice, 'users/alice/habits/h6'), habitDoc('alice', 'h6', { kind: 'semanal' })),
    )
  })

  it('rotina e lembrete são opcionais e só aceitam valores conhecidos (ADR-120)', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const save = (id: string, extra: Record<string, unknown>) =>
      setDoc(doc(alice, `users/alice/habits/${id}`), habitDoc('alice', id, extra))
    await assertSucceeds(save('r1', { routine: 'manha', reminderTime: '07:30' }))
    await assertSucceeds(save('r2', { routine: null, reminderTime: null }))
    await assertFails(save('r3', { routine: 'tarde', reminderTime: null }))
    await assertFails(save('r4', { routine: null, reminderTime: '24:00' }))
    await assertFails(save('r5', { routine: null, reminderTime: 730 }))
  })

  it('não troca o tipo do dono do hábito nem a data de criação', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      updateDoc(doc(alice, 'users/alice/habits/h1'), {
        ...habitDoc('alice', 'h1', { name: 'Ler mais', updatedBy: 'alice' }),
        version: 1,
      }),
    )
    await assertFails(
      updateDoc(doc(alice, 'users/alice/habits/h1'), {
        ...habitDoc('alice', 'h1', { createdAt: LATER, updatedBy: 'alice' }),
        version: 2,
      }),
    )
  })

  it('check-in exige id determinístico, hábito existente e pausa sem valor', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/habitCheckins/h1_2026-12-17'),
        checkinDoc('alice', 'h1', '2026-12-17'),
      ),
    )
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/habitCheckins/h1_2026-12-18'),
        checkinDoc('alice', 'h1', '2026-12-18', { status: 'pausa', value: 0 }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/habitCheckins/outro_2026-12-17'),
        checkinDoc('alice', 'h1', '2026-12-17'),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/habitCheckins/h9_2026-12-17'),
        checkinDoc('alice', 'h9', '2026-12-17'),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/habitCheckins/h1_2026-12-19'),
        checkinDoc('alice', 'h1', '2026-12-19', { status: 'pausa', value: 3 }),
      ),
    )
  })

  it('outro usuário não lê nem apaga check-ins de alice', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/habitCheckins/h1_2026-12-16')))
    await assertFails(deleteDoc(doc(bob, 'users/alice/habitCheckins/h1_2026-12-16')))
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice/habitCheckins/h1_2026-12-16')))
  })
})

describe('foco e pausas privados (ADR-046)', () => {
  it('dono inicia uma sessão correndo; não começa com tempo já acumulado', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/focusSessions/f3'), focusDoc('alice', 'f3')),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/focusSessions/f4'),
        focusDoc('alice', 'f4', { elapsedSeconds: 60 }),
      ),
    )
  })

  it('ligação com tarefa ou projeto: formato conferido e fixa depois de iniciar (ADR-121)', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const task = { id: 't1', title: 'Escrever' }
    const project = { id: 'p1', title: 'Livro' }
    const link = { workspaceId: 'w1', task, project }
    const save = (id: string, value: unknown) =>
      setDoc(doc(alice, `users/alice/focusSessions/${id}`), focusDoc('alice', id, { link: value }))
    await assertSucceeds(save('l1', link))
    await assertSucceeds(save('l2', { ...link, task: null }))
    await assertSucceeds(save('l3', null))
    await assertFails(save('l4', { ...link, task: null, project: null }))
    await assertFails(save('l5', { ...link, project: { id: 'p1' } }))
    await assertFails(save('l6', { ...link, extra: 1 }))
    const paused = { status: 'paused', runningSince: null, elapsedSeconds: 60, version: 1 }
    const ref = doc(alice, 'users/alice/focusSessions/l1')
    await assertFails(updateDoc(ref, { ...paused, link: { ...link, task: null } }))
    await assertSucceeds(updateDoc(ref, paused))
    // Sessão antiga, sem o campo, continua podendo ser pausada.
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/focusSessions/l7'), focusDoc('alice', 'l7')),
    )
    await assertSucceeds(updateDoc(doc(alice, 'users/alice/focusSessions/l7'), paused))
  })

  it('recusa corrida sem instante, minutos fora do limite e status desconhecido', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/focusSessions/f5'),
        focusDoc('alice', 'f5', { runningSince: null }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/focusSessions/f6'),
        focusDoc('alice', 'f6', { plannedMinutes: 0 }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/focusSessions/f7'),
        focusDoc('alice', 'f7', { plannedMinutes: 241 }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/focusSessions/f8'),
        focusDoc('alice', 'f8', { status: 'pendente' }),
      ),
    )
  })

  it('outro usuário não lê nem grava sessões de alice', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/focusSessions/f1')))
    await assertFails(setDoc(doc(bob, 'users/alice/focusSessions/f9'), focusDoc('bob', 'f9')))
  })

  it('pausar é uma atualização válida: corrida encerrada e tempo acumulado', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      updateDoc(doc(alice, 'users/alice/focusSessions/f1'), {
        ...focusDoc('alice', 'f1', {
          status: 'paused',
          runningSince: null,
          elapsedSeconds: 600,
          updatedBy: 'alice',
          updatedAt: LATER,
        }),
        version: 1,
      }),
    )
  })

  it('não apaga ajustes já registrados (trilha de auditoria) nem exclui a sessão', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      updateDoc(doc(alice, 'users/alice/focusSessions/f2'), {
        ...focusDoc('alice', 'f2', {
          status: 'completed',
          runningSince: null,
          elapsedSeconds: 1500,
          endedAt: NOW,
          adjustments: [],
          updatedBy: 'alice',
        }),
        version: 1,
      }),
    )
    await assertFails(deleteDoc(doc(alice, 'users/alice/focusSessions/f1')))
  })
})

describe('conexões externas (ADR-047)', () => {
  it('dono lê o status da própria conexão; ninguém grava e os tokens ficam fora do alcance do cliente', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/alice/integrations/spotify'), {
        provider: 'spotify',
        connected: true,
        connectedAt: NOW,
        account: null,
      })
      await setDoc(doc(ctx.firestore(), 'integrationSecrets/alice_spotify'), {
        uid: 'alice',
        provider: 'spotify',
        accessToken: 'AT',
      })
    })
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(getDoc(doc(alice, 'users/alice/integrations/spotify')))
    await assertFails(getDoc(doc(bob, 'users/alice/integrations/spotify')))
    await assertFails(
      setDoc(doc(alice, 'users/alice/integrations/discogs'), {
        provider: 'discogs',
        connected: true,
        connectedAt: NOW,
        account: 'x',
      }),
    )
    await assertFails(getDoc(doc(alice, 'integrationSecrets/alice_spotify')))
    await assertFails(setDoc(doc(alice, 'integrationSecrets/alice_discogs'), { token: 'k' }))
    await assertFails(getDoc(doc(alice, 'integrationPending/spotify_x')))
    await assertFails(getDoc(doc(alice, 'integrationPauses/spotify')))
    await assertFails(setDoc(doc(alice, 'integrationPauses/spotify'), { until: NOW }))
  })
})

describe('eventos copiados do Google (ADR-142) e do iCloud (ADR-143)', () => {
  it.each(['googleEvents', 'icloudEvents'])(
    '%s: só a própria pessoa lê, ninguém grava',
    async (name) => {
      const path = `users/alice/${name}/e1`
      await env.withSecurityRulesDisabled((ctx) =>
        setDoc(doc(ctx.firestore(), path), { id: 'e1', title: 'Consulta' }),
      )
      const alice = env.authenticatedContext('alice').firestore()
      const bob = env.authenticatedContext('bob').firestore()
      await assertSucceeds(getDoc(doc(alice, path)))
      await assertFails(getDoc(doc(bob, path)))
      await assertFails(setDoc(doc(alice, path), { id: 'e1', title: 'Outro' }))
      await assertFails(deleteDoc(doc(alice, path)))
    },
  )
})

describe('estudos (ADR-119)', () => {
  const course = (id: string, overrides: Record<string, unknown> = {}) => ({
    ...personalControl('alice', id),
    kind: 'conducao',
    title: 'Carta B',
    institution: '',
    dueDate: null,
    theoryGoal: 20,
    practiceGoal: null,
    notes: '',
    ...overrides,
  })
  const entry = (id: string, overrides: Record<string, unknown> = {}) => ({
    ...personalControl('alice', id),
    courseId: 'c1',
    kind: 'teorica',
    title: '',
    date: null,
    status: 'concluida',
    lessons: 10,
    result: '',
    ...overrides,
  })

  it('só o dono lê e grava; o curso valida tipo, metas e data', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    const ref = doc(alice, 'users/alice/studyCourses/c1')
    await assertSucceeds(setDoc(ref, course('c1')))
    await assertFails(getDoc(doc(bob, 'users/alice/studyCourses/c1')))
    await assertFails(setDoc(doc(bob, 'users/alice/studyCourses/c2'), course('c2')))
    for (const overrides of [
      { kind: 'curso' },
      { theoryGoal: 0 },
      { title: '' },
      { dueDate: '01/02/2027' },
    ])
      await assertFails(setDoc(doc(alice, 'users/alice/studyCourses/c3'), course('c3', overrides)))
    await assertFails(updateDoc(ref, { kind: 'curso', theoryGoal: null, version: 1 }))
    await assertSucceeds(updateDoc(ref, { theoryGoal: 25, version: 1 }))
    await assertFails(deleteDoc(ref))
  })

  it('a etapa exige curso existente e respeita o tipo', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(alice, 'users/alice/studyCourses/c1'), course('c1')))
    const ref = doc(alice, 'users/alice/studyEntries/e1')
    await assertSucceeds(setDoc(ref, entry('e1')))
    for (const overrides of [
      { courseId: 'nao-existe' },
      { status: 'reprovada' },
      { kind: 'exame-teorico' },
      { kind: 'prazo', lessons: 1 },
      { lessons: 101 },
    ])
      await assertFails(setDoc(doc(alice, 'users/alice/studyEntries/e2'), entry('e2', overrides)))
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/studyEntries/e3'),
        entry('e3', { kind: 'exame-teorico', lessons: 1, status: 'reprovada', date: '2027-01-10' }),
      ),
    )
    await assertSucceeds(updateDoc(ref, { state: 'deleted', deletedAt: NOW, version: 1 }))
    await assertFails(deleteDoc(ref))
  })
})

describe('versões de currículo (ADR-118)', () => {
  const resumeDoc = (owner: string, id: string, overrides: Record<string, unknown> = {}) => ({
    ...personalControl(owner, id),
    title: 'Frontend',
    number: 1,
    url: 'https://exemplo.test/cv.pdf',
    notes: '',
    ...overrides,
  })

  it('só o dono lê e cria; link com outro esquema é recusado', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(alice, 'users/alice/resumes/r1'), resumeDoc('alice', 'r1')))
    await assertFails(getDoc(doc(bob, 'users/alice/resumes/r1')))
    await assertFails(setDoc(doc(bob, 'users/alice/resumes/r2'), resumeDoc('bob', 'r2')))
    for (const overrides of [{ url: 'javascript:alert(1)' }, { number: 0 }, { title: '' }])
      await assertFails(
        setDoc(doc(alice, 'users/alice/resumes/r3'), resumeDoc('alice', 'r3', overrides)),
      )
  })

  it('uma versão salva só pode ser arquivada ou reativada', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const ref = doc(alice, 'users/alice/resumes/r4')
    await assertSucceeds(setDoc(ref, resumeDoc('alice', 'r4')))
    for (const change of [{ title: 'Outro' }, { url: '' }, { number: 2 }, { notes: 'x' }])
      await assertFails(updateDoc(ref, { ...change, version: 1 }))
    await assertSucceeds(updateDoc(ref, { state: 'archived', version: 1 }))
    await assertSucceeds(updateDoc(ref, { state: 'active', version: 2 }))
    await assertFails(deleteDoc(ref))
  })

  it('a candidatura só aponta para um currículo que existe na mesma conta', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(alice, 'users/alice/resumes/r5'), resumeDoc('alice', 'r5')))
    const save = (id: string, resumeId: unknown) =>
      setDoc(
        doc(alice, `users/alice/applications/${id}`),
        applicationDoc('alice', id, { resumeId }),
      )
    await assertSucceeds(save('cv1', 'r5'))
    await assertSucceeds(save('cv2', null))
    await assertFails(save('cv3', 'nao-existe'))
    await assertFails(save('cv4', 7))
  })
})

describe('candidaturas privadas (ADR-048)', () => {
  it('dono cria candidatura válida; outro usuário não lê nem grava', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/applications/a1'), applicationDoc('alice', 'a1')),
    )
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/applications/a1')))
    await assertFails(setDoc(doc(bob, 'users/alice/applications/a2'), applicationDoc('bob', 'a2')))
  })

  it('etapa enviada exige a data do envio; contato exige envio', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/applications/a3'),
        applicationDoc('alice', 'a3', { appliedAt: null }),
      ),
    )
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/applications/a4'),
        applicationDoc('alice', 'a4', { stage: 'salva', appliedAt: null }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/applications/a5'),
        applicationDoc('alice', 'a5', {
          stage: 'salva',
          appliedAt: null,
          lastContactAt: '2026-12-11',
        }),
      ),
    )
  })

  it('recusa etapa, modelo de trabalho e data fora do contrato', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/applications/b1'),
        applicationDoc('alice', 'b1', { stage: 'estagio-inventado' }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/applications/b2'),
        applicationDoc('alice', 'b2', { workModel: 'marciano' }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/applications/b3'),
        applicationDoc('alice', 'b3', { appliedAt: '10/12/2026' }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/applications/b4'),
        applicationDoc('alice', 'b4', { company: '' }),
      ),
    )
  })

  it('atualização exige versão seguinte e não aceita exclusão física', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/applications/c1'), applicationDoc('alice', 'c1')),
    )
    await assertSucceeds(
      updateDoc(doc(alice, 'users/alice/applications/c1'), {
        ...applicationDoc('alice', 'c1', {
          stage: 'entrevista',
          lastContactAt: '2026-12-12',
          updatedBy: 'alice',
        }),
        version: 1,
      }),
    )
    await assertFails(
      updateDoc(doc(alice, 'users/alice/applications/c1'), {
        ...applicationDoc('alice', 'c1', { updatedBy: 'alice' }),
        version: 5,
      }),
    )
    await assertFails(deleteDoc(doc(alice, 'users/alice/applications/c1')))
  })
})

describe('prática privada (ADR-051)', () => {
  function practiceItemDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
    return {
      ...personalControl(owner, id),
      kind: 'leitura',
      title: 'Dom Casmurro',
      totalPages: 256,
      notes: '',
      ...overrides,
    }
  }

  function practiceSessionDoc(
    owner: string,
    id: string,
    itemId: string,
    overrides: Record<string, unknown> = {},
  ) {
    return {
      ...personalControl(owner, id),
      itemId,
      date: '2026-12-17',
      minutes: 30,
      pages: 12,
      note: '',
      ...overrides,
    }
  }

  it('dono cria item válido; outro usuário não lê nem grava', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/practiceItems/p1'), practiceItemDoc('alice', 'p1')),
    )
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/practiceItems/p1')))
    await assertFails(
      setDoc(doc(bob, 'users/alice/practiceItems/p2'), practiceItemDoc('bob', 'p2')),
    )
  })

  it('violão não aceita total de páginas; tipo fora da lista é recusado', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/practiceItems/p3'),
        practiceItemDoc('alice', 'p3', { kind: 'violao', totalPages: 10 }),
      ),
    )
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/practiceItems/p4'),
        practiceItemDoc('alice', 'p4', { kind: 'violao', totalPages: null }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/practiceItems/p5'),
        practiceItemDoc('alice', 'p5', { kind: 'piano' }),
      ),
    )
  })

  it('só violão aponta para uma música, e ela precisa existir na mesma conta (LIFE-37)', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/alice/songs/cancao'), { title: 'Asa Branca' })
      await setDoc(doc(context.firestore(), 'users/bob/songs/alheia'), { title: 'De Bob' })
    })
    const save = (overrides: Record<string, unknown>) =>
      setDoc(
        doc(alice, 'users/alice/practiceItems/p8'),
        practiceItemDoc('alice', 'p8', { kind: 'violao', totalPages: null, ...overrides }),
      )
    await assertFails(save({ songId: 'alheia' }))
    await assertFails(save({ songId: '../songs/cancao' }))
    await assertFails(save({ songId: 'cancao', kind: 'leitura' }))
    await assertSucceeds(save({ songId: 'cancao' }))
  })

  it('sessão só se grava com item existente e minutos válidos', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/practiceItems/p6'), practiceItemDoc('alice', 'p6')),
    )
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/practiceSessions/p6_s1'),
        practiceSessionDoc('alice', 'p6_s1', 'p6'),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/practiceSessions/outro_s1'),
        practiceSessionDoc('alice', 'outro_s1', 'inexistente'),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/practiceSessions/p6_s2'),
        practiceSessionDoc('alice', 'p6_s2', 'p6', { minutes: 0 }),
      ),
    )
  })

  it('item é atualizado com versão seguinte e nunca apagado fisicamente; sessão pode ser apagada pelo dono', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/practiceItems/p7'), practiceItemDoc('alice', 'p7')),
    )
    await assertSucceeds(
      updateDoc(doc(alice, 'users/alice/practiceItems/p7'), {
        ...practiceItemDoc('alice', 'p7', { title: 'Dom Casmurro (2ª leitura)' }),
        version: 1,
      }),
    )
    await assertFails(deleteDoc(doc(alice, 'users/alice/practiceItems/p7')))
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/practiceSessions/p7_s1'),
        practiceSessionDoc('alice', 'p7_s1', 'p7'),
      ),
    )
    await assertFails(deleteDoc(doc(bob, 'users/alice/practiceSessions/p7_s1')))
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice/practiceSessions/p7_s1')))
  })
})

describe('músicas guardadas (ADR-092)', () => {
  const songDoc = (owner: string, id: string, overrides: Record<string, unknown> = {}) => ({
    ...personalControl(owner, id),
    title: 'Asa Branca',
    artist: 'Luiz Gonzaga',
    chart: '',
    chartSource: '',
    chartLicense: 'desconhecida',
    lyricsId: null,
    spotifyTrackId: null,
    ...overrides,
  })

  it('dono cria, edita na versão seguinte e não apaga; outro usuário não lê nem grava', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    const ref = doc(alice, 'users/alice/songs/m1')
    await assertSucceeds(setDoc(ref, songDoc('alice', 'm1')))
    await assertFails(getDoc(doc(bob, 'users/alice/songs/m1')))
    await assertFails(setDoc(doc(bob, 'users/alice/songs/m2'), songDoc('bob', 'm2')))
    const edited = {
      chart: 'C G',
      chartSource: 'Eu tirei',
      chartLicense: 'propria',
      lyricsId: 42,
      spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC',
    }
    await assertFails(updateDoc(ref, { ...edited, version: 5 }))
    await assertSucceeds(updateDoc(ref, { ...edited, version: 1 }))
    // Favorita e listas entram numa música gravada sem esses campos (LIFE-36).
    const saved = { favorite: true, lists: ['Churrasco'] }
    await assertFails(updateDoc(doc(bob, 'users/alice/songs/m1'), { ...saved, version: 2 }))
    await assertSucceeds(updateDoc(ref, { ...saved, version: 2 }))
    await assertFails(deleteDoc(ref))
  })

  it('recusa cifra sem origem, licença fora da lista, identificador inválido e campo extra', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const invalid = [
      { chart: 'C G' },
      { chart: 'a'.repeat(20001), chartSource: 'x' },
      { chartLicense: 'outra' },
      { lyricsId: 0 },
      { lyricsId: '42' },
      { spotifyTrackId: 'a/../b' },
      { lyrics: 'texto da letra' },
      { favorite: 'sim' },
      { lists: 'Churrasco' },
      { lists: Array.from({ length: 21 }, (_, i) => `Lista ${i}`) },
    ]
    for (const overrides of invalid) {
      await assertFails(
        setDoc(doc(alice, 'users/alice/songs/m3'), songDoc('alice', 'm3', overrides)),
      )
    }
  })
})

describe('partituras (ADR-170)', () => {
  it('só o dono anexa, numa música que existe; não edita, mas remove', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    const scoreDoc = (id: string, overrides: Record<string, unknown> = {}) => ({
      ...personalControl('alice', id),
      fileName: 'estudo.gp5',
      source: 'Eu escrevi',
      license: 'propria',
      data: 'H4sI',
      ...overrides,
    })
    const ref = doc(alice, 'users/alice/songScores/m1')
    await assertFails(setDoc(ref, scoreDoc('m1')))
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/songs/m1'), {
        ...personalControl('alice', 'm1'),
        title: 'Estudo',
        artist: '',
        chart: '',
        chartSource: '',
        chartLicense: 'desconhecida',
        lyricsId: null,
        spotifyTrackId: null,
      }),
    )
    for (const invalid of [
      { source: '' },
      { license: 'outra' },
      { data: '' },
      { data: 'a'.repeat(900_001) },
      { outro: 1 },
    ])
      await assertFails(setDoc(ref, scoreDoc('m1', invalid)))
    await assertSucceeds(setDoc(ref, scoreDoc('m1', { data: 'a'.repeat(900_000) })))
    await assertFails(getDoc(doc(bob, 'users/alice/songScores/m1')))
    await assertFails(updateDoc(ref, { source: 'Outro', version: 1 }))
    await assertFails(deleteDoc(doc(bob, 'users/alice/songScores/m1')))
    await assertSucceeds(deleteDoc(ref))
  })
})

describe('anotações em PDF (ADR-116)', () => {
  const annotationDoc = (owner: string, id: string, overrides: Record<string, unknown> = {}) => ({
    ...personalControl(owner, id),
    attachmentId: 'anexo-1',
    page: 2,
    start: 0,
    end: 6,
    quote: 'Pagina',
    note: '',
    ...overrides,
  })

  it('dono cria, edita na versão seguinte e não apaga; outro usuário não lê nem grava', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    const ref = doc(alice, 'users/alice/pdfAnnotations/n1')
    await assertSucceeds(setDoc(ref, annotationDoc('alice', 'n1')))
    await assertFails(getDoc(doc(bob, 'users/alice/pdfAnnotations/n1')))
    await assertFails(setDoc(doc(bob, 'users/alice/pdfAnnotations/n2'), annotationDoc('bob', 'n2')))
    await assertFails(updateDoc(ref, { note: 'Rever', version: 5 }))
    await assertFails(updateDoc(ref, { attachmentId: 'outro', version: 1 }))
    await assertSucceeds(updateDoc(ref, { note: 'Rever', version: 1 }))
    await assertFails(deleteDoc(ref))
  })

  it('recusa anotação vazia, posição invertida, texto longo e campo extra', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const invalid = [
      { start: 0, end: 0, quote: '' },
      { start: 7 },
      { page: 0 },
      { attachmentId: 'a/b' },
      { quote: 'a'.repeat(1001) },
      { note: 'a'.repeat(2001) },
      { cor: 'azul' },
    ]
    for (const overrides of invalid) {
      await assertFails(
        setDoc(
          doc(alice, 'users/alice/pdfAnnotations/n3'),
          annotationDoc('alice', 'n3', overrides),
        ),
      )
    }
  })
})

describe('entrevistas privadas (ADR-053)', () => {
  function interviewDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
    return {
      ...personalControl(owner, id),
      applicationId: 'app-1',
      scheduledAt: '2026-12-20T14:30:00.000Z',
      kind: 'rh',
      format: 'online',
      place: 'Meet',
      status: 'agendada',
      notes: '',
      ...overrides,
    }
  }

  it('dono agenda entrevista de candidatura existente; outro usuário não lê nem grava', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/applications/app-1'), applicationDoc('alice', 'app-1')),
    )
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/interviews/i1'), interviewDoc('alice', 'i1')),
    )
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/interviews/i1')))
    await assertFails(setDoc(doc(bob, 'users/alice/interviews/i2'), interviewDoc('bob', 'i2')))
  })

  it('não agenda para candidatura inexistente', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/interviews/i3'),
        interviewDoc('alice', 'i3', { applicationId: 'nao-existe' }),
      ),
    )
  })

  it('recusa instante sem UTC, tipo, formato e situação fora da lista', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/applications/app-1'), applicationDoc('alice', 'app-1')),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/interviews/i4'),
        interviewDoc('alice', 'i4', { scheduledAt: '2026-12-20T14:30:00' }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/interviews/i5'),
        interviewDoc('alice', 'i5', { kind: 'bingo' }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/interviews/i6'),
        interviewDoc('alice', 'i6', { format: 'correio' }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/interviews/i7'),
        interviewDoc('alice', 'i7', { status: 'talvez' }),
      ),
    )
  })

  it('reagendar guarda o horário anterior e arquivar não mexe nele (ADR-117)', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await setDoc(doc(alice, 'users/alice/applications/app-1'), applicationDoc('alice', 'app-1'))
    const ref = doc(alice, 'users/alice/interviews/r1')
    await assertSucceeds(setDoc(ref, interviewDoc('alice', 'r1')))
    const first = '2026-12-20T14:30:00.000Z'
    const second = '2026-12-22T10:00:00.000Z'
    const third = '2026-12-23T10:00:00.000Z'
    await assertFails(updateDoc(ref, { scheduledAt: second, version: 1 }))
    await assertFails(updateDoc(ref, { previousDates: [first], version: 1 }))
    await assertFails(updateDoc(ref, { scheduledAt: second, previousDates: [third], version: 1 }))
    await assertSucceeds(
      updateDoc(ref, { scheduledAt: second, previousDates: [first], version: 1 }),
    )
    await assertFails(updateDoc(ref, { scheduledAt: third, previousDates: [second], version: 2 }))
    await assertSucceeds(updateDoc(ref, { state: 'archived', version: 2 }))
    await assertFails(updateDoc(ref, { previousDates: [], version: 3 }))
    await assertSucceeds(updateDoc(ref, { state: 'active', status: 'cancelada', version: 3 }))
    await assertFails(
      updateDoc(ref, { scheduledAt: third, previousDates: [first, second], version: 4 }),
    )
  })

  it('registra o desfecho com a versão seguinte; repetir a versão é recusado', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/applications/app-1'), applicationDoc('alice', 'app-1')),
    )
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/interviews/i8'), interviewDoc('alice', 'i8')),
    )
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/interviews/i8'),
        interviewDoc('alice', 'i8', { status: 'realizada', version: 1 }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/interviews/i8'),
        interviewDoc('alice', 'i8', { status: 'cancelada', version: 1 }),
      ),
    )
    await assertFails(deleteDoc(doc(alice, 'users/alice/interviews/i8')))
  })
})

describe('finanças privadas (ADR-054)', () => {
  function transactionDoc(owner: string, id: string, overrides: Record<string, unknown> = {}) {
    return {
      ...personalControl(owner, id),
      kind: 'despesa',
      amountCents: 25050,
      date: '2026-12-10',
      category: 'Moradia',
      description: 'Aluguel',
      ...overrides,
    }
  }

  it('dono registra lançamento; outro usuário não lê nem grava', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/transactions/t1'), transactionDoc('alice', 't1')),
    )
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/transactions/t1')))
    await assertFails(setDoc(doc(bob, 'users/alice/transactions/t2'), transactionDoc('bob', 't2')))
  })

  it('valor em centavos inteiros: decimal e zero são recusados', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/transactions/t3'),
        transactionDoc('alice', 't3', { amountCents: 250.5 }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/transactions/t4'),
        transactionDoc('alice', 't4', { amountCents: 0 }),
      ),
    )
  })

  it('mês inválido e tipo fora de receita/despesa são recusados', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/transactions/t5'),
        transactionDoc('alice', 't5', { date: '2026-13-01' }),
      ),
    )
    await assertFails(
      setDoc(
        doc(alice, 'users/alice/transactions/t6'),
        transactionDoc('alice', 't6', { kind: 'investimento' }),
      ),
    )
  })

  it('lixeira é uma atualização com versão seguinte; não há exclusão física', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/transactions/t7'), transactionDoc('alice', 't7')),
    )
    await assertSucceeds(
      setDoc(
        doc(alice, 'users/alice/transactions/t7'),
        transactionDoc('alice', 't7', {
          version: 1,
          state: 'deleted',
          deletedAt: NOW,
        }),
      ),
    )
    await assertFails(deleteDoc(doc(alice, 'users/alice/transactions/t7')))
  })

  it('orçamento por categoria: só o dono, limite em centavos e categoria fixa (LIFE-38)', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    const path = 'users/alice/financeBudgets/b1'
    const budget = (overrides: Record<string, unknown> = {}) => ({
      ...personalControl('alice', 'b1'),
      category: 'Lazer',
      limitCents: 40000,
      searchKey: 'lazer',
      ...overrides,
    })
    for (const invalid of [
      { limitCents: 0 },
      { limitCents: 10.5 },
      { limitCents: 100_000_000_001 },
      { category: '' },
      { category: 'x'.repeat(41) },
      { extra: true },
    ])
      await assertFails(setDoc(doc(alice, path), budget(invalid)))
    await assertFails(setDoc(doc(bob, path), budget()))
    await assertSucceeds(setDoc(doc(alice, path), budget()))
    await assertFails(getDoc(doc(bob, path)))

    await assertFails(setDoc(doc(alice, path), budget({ limitCents: 50000 })))
    await assertFails(setDoc(doc(alice, path), budget({ version: 1, searchKey: 'outra' })))
    await assertSucceeds(setDoc(doc(alice, path), budget({ version: 1, limitCents: 50000 })))
    await assertSucceeds(
      setDoc(doc(alice, path), budget({ version: 2, state: 'deleted', deletedAt: NOW })),
    )
    await assertFails(deleteDoc(doc(alice, path)))
  })

  it('despesa recorrente: só da própria pessoa, com campos válidos e versão seguida (LIFE-70)', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const bob = env.authenticatedContext('bob').firestore()
    const path = 'users/alice/recurringExpenses/r1'
    const expense = (overrides: Record<string, unknown> = {}) => ({
      ...personalControl('alice', 'r1'),
      description: 'Internet',
      category: 'Casa',
      amountCents: 9990,
      everyMonths: 1,
      nextDue: '2027-01-31',
      dueDay: 31,
      reminderDays: 3,
      status: 'active',
      ...overrides,
    })
    for (const invalid of [
      { amountCents: 0 },
      { amountCents: 10.5 },
      { description: '' },
      { category: 'x'.repeat(41) },
      { everyMonths: 4 },
      { nextDue: '2027-13-01' },
      { dueDay: 32 },
      { reminderDays: 31 },
      { status: 'paused' },
      { state: 'deleted', deletedAt: NOW },
      { ownerId: 'bob' },
      { extra: true },
    ])
      await assertFails(setDoc(doc(alice, path), expense(invalid)))
    await assertFails(setDoc(doc(bob, path), expense()))
    await assertSucceeds(setDoc(doc(alice, path), expense()))
    await assertFails(getDoc(doc(bob, path)))
    await assertSucceeds(getDoc(doc(alice, path)))

    await assertFails(setDoc(doc(alice, path), expense({ status: 'paused' })))
    await assertFails(setDoc(doc(alice, path), expense({ version: 1, status: 'outro' })))
    await assertFails(setDoc(doc(alice, path), expense({ version: 1, createdBy: 'bob' })))
    await assertSucceeds(setDoc(doc(alice, path), expense({ version: 1, status: 'paused' })))
    await assertSucceeds(setDoc(doc(alice, path), expense({ version: 2, status: 'ended' })))
    await assertFails(deleteDoc(doc(alice, path)))
  })
})

describe('folgas e dias de trabalho do espaço (LIFE-90)', () => {
  const path = (id: string) => `workspaces/ws1/scheduleEntries/${id}`
  const entry = (id: string, by: string, overrides: Record<string, unknown> = {}) => ({
    ...control('ws1', id, by),
    kind: 'folga',
    startDate: '2026-12-24',
    endDate: '2026-12-26',
    personName: 'Pessoa',
    note: '',
    ...overrides,
  })
  const as = (uid: string) => env.authenticatedContext(uid).firestore()

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path('b1')), entry('b1', 'bob'))
      await setDoc(doc(ctx.firestore(), path('c1')), entry('c1', 'carol'))
    })
  })

  it('todos os membros leem; quem está fora do espaço não', async () => {
    for (const uid of ['alice', 'bob', 'carol'])
      await assertSucceeds(getDocs(collection(as(uid), 'workspaces/ws1/scheduleEntries')))
    await assertFails(getDocs(collection(as('mallory'), 'workspaces/ws1/scheduleEntries')))
    await assertFails(
      getDocs(
        collection(env.unauthenticatedContext().firestore(), 'workspaces/ws1/scheduleEntries'),
      ),
    )
  })

  it('cada pessoa cria, edita e apaga só as próprias, nem a dona do espaço mexe nas outras', async () => {
    const bob = as('bob')
    await assertSucceeds(setDoc(doc(bob, path('b2')), entry('b2', 'bob')))
    await assertSucceeds(
      setDoc(doc(bob, path('b1')), entry('b1', 'bob', { version: 1, kind: 'trabalho' })),
    )
    const alice = as('alice')
    await assertFails(
      updateDoc(doc(alice, path('b1')), { note: 'x', version: 2, updatedBy: 'alice' }),
    )
    await assertFails(setDoc(doc(alice, path('b1')), entry('b1', 'alice', { version: 2 })))
    await assertFails(deleteDoc(doc(alice, path('b1'))))
    await assertFails(setDoc(doc(alice, path('b3')), entry('b3', 'bob')))
    await assertSucceeds(deleteDoc(doc(bob, path('b1'))))
  })

  it('leitor só vê, mesmo um período que já foi dele; de fora ninguém grava', async () => {
    const carol = as('carol')
    await assertFails(setDoc(doc(carol, path('c2')), entry('c2', 'carol')))
    await assertFails(setDoc(doc(carol, path('c1')), entry('c1', 'carol', { version: 1 })))
    await assertFails(deleteDoc(doc(carol, path('c1'))))
    await assertFails(setDoc(doc(as('mallory'), path('m1')), entry('m1', 'mallory')))
  })

  it('recusa formato inválido e versão fora de ordem', async () => {
    const bob = as('bob')
    for (const change of [
      { endDate: '2026-12-23' },
      { startDate: '24/12/2026' },
      { kind: 'ferias' },
      { personName: '' },
      { note: 'x'.repeat(201) },
      { extra: true },
      { state: 'archived' },
      { version: 1 },
    ])
      await assertFails(setDoc(doc(bob, path('b4')), entry('b4', 'bob', change)))
    await assertFails(setDoc(doc(bob, path('b1')), entry('b1', 'bob', { version: 5 })))
    await assertFails(
      setDoc(doc(bob, path('b1')), entry('b1', 'bob', { version: 1, createdAt: LATER })),
    )
  })
})

describe('viagens do espaço (LIFE-39)', () => {
  const at = (uid: string, path: string) =>
    doc(env.authenticatedContext(uid).firestore(), `workspaces/ws1/${path}`)
  const trip = (id: string, by: string, overrides: Record<string, unknown> = {}) => ({
    ...control('ws1', id, by),
    title: 'Porto',
    destination: '',
    startDate: '2026-12-26',
    endDate: '2026-12-28',
    currency: 'EUR',
    budgetCents: null,
    notes: '',
    ...overrides,
  })
  const item = (id: string, by: string, overrides: Record<string, unknown> = {}) => ({
    ...control('ws1', id, by),
    tripId: 't1',
    title: 'Museu',
    date: '2026-12-26',
    time: '10:30',
    place: '',
    costCents: 1200,
    ...overrides,
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/trips/t1'), trip('t1', 'alice'))
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/trips/t2'), trip('t2', 'alice'))
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/tripItems/i1'), item('i1', 'alice'))
    })
  })

  it('membros leem; quem edita grava o que é de outro membro; leitor e quem é de fora não', async () => {
    for (const path of ['trips/t1', 'tripItems/i1']) {
      await assertSucceeds(getDoc(at('carol', path)))
      await assertFails(getDoc(at('mallory', path)))
    }
    const changed = { version: 1, updatedBy: 'bob' }
    await assertSucceeds(setDoc(at('bob', 'trips/t1'), trip('t1', 'alice', changed)))
    await assertSucceeds(setDoc(at('bob', 'tripItems/i1'), item('i1', 'alice', changed)))
    for (const uid of ['carol', 'mallory']) {
      await assertFails(setDoc(at(uid, 'trips/n1'), trip('n1', uid)))
      await assertFails(setDoc(at(uid, 'tripItems/n1'), item('n1', uid)))
    }
    await assertFails(deleteDoc(at('alice', 'trips/t1')))
    await assertFails(deleteDoc(at('alice', 'tripItems/i1')))
  })

  it('recusa viagem inválida e troca de moeda', async () => {
    for (const change of [
      { endDate: '2026-12-25' },
      { startDate: '26/12/2026' },
      { title: '' },
      { currency: 'euro' },
      { budgetCents: 0 },
      { budgetCents: 10.5 },
      { extra: true },
      { version: 1 },
    ])
      await assertFails(setDoc(at('alice', 'trips/n1'), trip('n1', 'alice', change)))
    await assertSucceeds(setDoc(at('alice', 'trips/n1'), trip('n1', 'alice', { budgetCents: 100 })))
    await assertFails(
      setDoc(at('alice', 'trips/t1'), trip('t1', 'alice', { version: 1, currency: 'USD' })),
    )
  })

  it('item exige viagem do espaço, que não muda, e horário só com dia', async () => {
    for (const change of [
      { tripId: 'nao-existe' },
      { date: null },
      { time: '24:00' },
      { costCents: -1 },
      { title: '' },
      { place: 'x'.repeat(201) },
    ])
      await assertFails(setDoc(at('alice', 'tripItems/n1'), item('n1', 'alice', change)))
    await assertSucceeds(
      setDoc(at('alice', 'tripItems/n1'), item('n1', 'alice', { date: null, time: null })),
    )
    await assertFails(
      setDoc(at('alice', 'tripItems/i1'), item('i1', 'alice', { version: 1, tripId: 't2' })),
    )
  })
})

describe('locais do espaço (LIFE-44)', () => {
  const at = (uid: string, id: string) =>
    doc(env.authenticatedContext(uid).firestore(), `workspaces/ws1/places/${id}`)
  const place = (id: string, by: string, overrides: Record<string, unknown> = {}) => ({
    ...control('ws1', id, by),
    name: 'Casa',
    address: 'Rua de Exemplo 1, Porto, Portugal',
    lat: 41.15,
    lng: -8,
    ...overrides,
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/places/p1'), place('p1', 'alice'))
    })
  })

  it('membros leem; quem edita grava; leitor e quem é de fora não; ninguém apaga', async () => {
    await assertSucceeds(getDoc(at('carol', 'p1')))
    await assertFails(getDoc(at('mallory', 'p1')))
    await assertSucceeds(setDoc(at('bob', 'n1'), place('n1', 'bob')))
    await assertSucceeds(
      setDoc(at('bob', 'p1'), place('p1', 'alice', { version: 1, updatedBy: 'bob' })),
    )
    for (const uid of ['carol', 'mallory'])
      await assertFails(setDoc(at(uid, 'n2'), place('n2', uid)))
    await assertFails(deleteDoc(at('alice', 'p1')))
  })

  it('recusa local inválido', async () => {
    for (const change of [
      { name: '' },
      { address: '' },
      { lat: 91 },
      { lng: '-8' },
      { extra: true },
      { version: 1 },
    ])
      await assertFails(setDoc(at('alice', 'n1'), place('n1', 'alice', change)))
  })
})

describe('mapas mentais do espaço (LIFE-40)', () => {
  const at = (uid: string, id: string) =>
    doc(env.authenticatedContext(uid).firestore(), `workspaces/ws1/mindMaps/${id}`)
  const map = (id: string, by: string, overrides: Record<string, unknown> = {}) => ({
    ...control('ws1', id, by),
    title: 'Mapa',
    nodes: [{ id: 'a', text: 'Ideia', x: 0, y: 0 }],
    edges: [],
    ...overrides,
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/mindMaps/m1'), map('m1', 'alice'))
    })
  })

  it('membros leem, quem edita grava e leitor ou quem é de fora não grava', async () => {
    await assertSucceeds(getDoc(at('carol', 'm1')))
    await assertFails(getDoc(at('mallory', 'm1')))
    await assertSucceeds(
      setDoc(at('bob', 'm1'), map('m1', 'alice', { version: 1, updatedBy: 'bob', nodes: [] })),
    )
    for (const uid of ['carol', 'mallory']) await assertFails(setDoc(at(uid, 'n1'), map('n1', uid)))
    await assertFails(deleteDoc(at('alice', 'm1')))
  })

  it('recusa formato inválido, mapa grande demais e versão repetida', async () => {
    for (const change of [
      { title: '' },
      { nodes: 'x' },
      { nodes: Array.from({ length: 201 }, (_, i) => i) },
      { edges: Array.from({ length: 401 }, (_, i) => i) },
      { extra: true },
    ])
      await assertFails(setDoc(at('alice', 'n1'), map('n1', 'alice', change)))
    await assertSucceeds(setDoc(at('alice', 'n1'), map('n1', 'alice')))
    await assertFails(setDoc(at('alice', 'm1'), map('m1', 'alice', { title: 'Outro' })))
  })
})

describe('vínculos entre módulos (ADR-141)', () => {
  const at = (uid: string, id: string, ws = 'ws1') =>
    doc(env.authenticatedContext(uid).firestore(), `workspaces/${ws}/recordLinks/${id}`)
  const ID = 'notes_n1__trips_v1'
  const link = (by: string, overrides: Record<string, unknown> = {}) => ({
    ...control('ws1', ID, by),
    searchKey: '',
    a: { kind: 'notes', id: 'n1' },
    b: { kind: 'trips', id: 'v1' },
    ...overrides,
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'workspaces/ws1/notes/n1'), noteDoc('ws1', 'n1', 'alice'))
      await setDoc(doc(db, 'workspaces/ws1/trips/v1'), control('ws1', 'v1', 'alice'))
      await setDoc(doc(db, 'workspaces/ws1/trips/lixo'), {
        ...control('ws1', 'lixo', 'alice'),
        state: 'deleted',
        deletedAt: NOW,
      })
      await setDoc(doc(db, 'workspaces/ws2/trips/fora'), control('ws2', 'fora', 'mallory'))
      await setDoc(doc(db, 'users/alice/documents/d1'), personalControl('alice', 'd1'))
    })
  })

  it('quem edita cria e desfaz; leitor só lê; quem é de fora não vê', async () => {
    for (const uid of ['carol', 'mallory']) await assertFails(setDoc(at(uid, ID), link(uid)))
    await assertSucceeds(setDoc(at('bob', ID), link('bob')))
    await assertSucceeds(getDoc(at('carol', ID)))
    await assertFails(getDoc(at('mallory', ID)))
    await assertFails(updateDoc(at('bob', ID), { version: 1 }))
    for (const uid of ['carol', 'mallory']) await assertFails(deleteDoc(at(uid, ID)))
    await assertSucceeds(deleteDoc(at('alice', ID)))
  })

  it('recusa quando uma das pontas não é um registro ativo deste espaço', async () => {
    const pair = (a: { kind: string; id: string }, b: { kind: string; id: string }) => {
      const id = `${a.kind}_${a.id}__${b.kind}_${b.id}`
      return setDoc(at('alice', id), link('alice', { id, a, b }))
    }
    const note = { kind: 'notes', id: 'n1' }
    const trip = { kind: 'trips', id: 'v1' }
    await assertFails(pair(note, { kind: 'trips', id: 'nada' }))
    await assertFails(pair({ kind: 'notes', id: 'nada' }, trip))
    await assertFails(pair(note, { kind: 'trips', id: 'fora' }))
    await assertFails(pair(note, { kind: 'trips', id: 'lixo' }))
    await assertFails(pair({ kind: 'documents', id: 'd1' }, trip))
    await assertFails(pair({ kind: 'members', id: 'alice' }, trip))
    // Fora de ordem ou do mesmo tipo.
    await assertFails(pair(trip, note))
    await assertFails(pair(trip, trip))
    await assertSucceeds(pair(note, trip))
  })

  it('o vínculo com documento fica na conta do dono, e só ele vê (ADR-178)', async () => {
    const own = (uid: string, id: string, owner = 'alice') =>
      doc(env.authenticatedContext(uid).firestore(), `users/${owner}/documentLinks/${id}`)
    const DOC = 'documents_d1__trips_v1'
    const docLink = (overrides: Record<string, unknown> = {}) => ({
      ...personalControl('alice', DOC),
      workspaceId: 'ws1',
      a: { kind: 'documents', id: 'd1' },
      b: { kind: 'trips', id: 'v1' },
      ...overrides,
    })
    const other = (id: string, overrides: Record<string, unknown>) =>
      setDoc(own('alice', id), docLink({ id, ...overrides }))
    await assertFails(setDoc(own('bob', DOC), docLink()))
    await assertFails(other('documents_nada__trips_v1', { a: { kind: 'documents', id: 'nada' } }))
    await assertFails(other('documents_d1__trips_lixo', { b: { kind: 'trips', id: 'lixo' } }))
    // Espaço de que a pessoa não participa.
    await assertFails(
      other('documents_d1__trips_fora', { workspaceId: 'ws2', b: { kind: 'trips', id: 'fora' } }),
    )
    await assertFails(other('outro', {}))
    await assertFails(other(DOC, { title: 'Passaporte' }))
    await assertSucceeds(setDoc(own('alice', DOC), docLink()))
    await assertSucceeds(getDoc(own('alice', DOC)))
    await assertFails(updateDoc(own('alice', DOC), { version: 1 }))
    // bob e carol são do mesmo espaço.
    for (const uid of ['bob', 'carol', 'mallory']) {
      await assertFails(getDoc(own(uid, DOC)))
      await assertFails(
        getDocs(collection(env.authenticatedContext(uid).firestore(), 'users/alice/documentLinks')),
      )
      await assertFails(deleteDoc(own(uid, DOC)))
    }
    await assertSucceeds(deleteDoc(own('alice', DOC)))
  })

  it('o id é o do par, e nada além dos campos previstos entra', async () => {
    await assertFails(setDoc(at('alice', 'outro'), link('alice', { id: 'outro' })))
    await assertFails(setDoc(at('alice', ID), link('alice', { extra: true })))
    await assertFails(
      setDoc(at('alice', ID), link('alice', { a: { kind: 'notes', id: 'n1', title: 'x' } })),
    )
    await assertFails(setDoc(at('alice', ID), link('bob')))
  })
})
