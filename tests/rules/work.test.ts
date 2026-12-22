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
  doc,
  deleteDoc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'

const rules = readFileSync(join(import.meta.dirname, '../../firestore.rules'), 'utf8')
const NOW = '2026-12-17T10:00:00.000Z'
const LATER = '2026-12-17T11:00:00.000Z'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-lifeos-work', firestore: { rules } })
})

afterAll(async () => {
  await env.cleanup()
})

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
    await setDoc(doc(db, 'workspaces/ws2'), {
      id: 'ws2',
      type: 'shared',
      name: 'Outra',
      ownerUid: 'dave',
    })
    await setDoc(doc(db, 'workspaces/ws2/members/dave'), { uid: 'dave', role: 'owner' })
    await setDoc(doc(db, 'workspaces/ws1/projects/p1'), projectDoc('ws1', 'p1', 'alice'))
    await setDoc(doc(db, 'workspaces/ws1/tasks/t1'), taskDoc('ws1', 't1', 'alice'))
  })
})

function base(workspaceId: string, id: string, by: string) {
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
    deletedAt: null,
    searchKey: 'x',
  }
}

function taskDoc(workspaceId: string, id: string, by: string, title = 'Compras') {
  return {
    ...base(workspaceId, id, by),
    title,
    description: '',
    status: 'todo',
    priority: 'none',
    projectId: null,
    dueDate: null,
    estimateMinutes: null,
    completedAt: null,
    origin: 'manual',
    searchKey: title.toLowerCase(),
  }
}

function projectDoc(workspaceId: string, id: string, by: string) {
  return {
    ...base(workspaceId, id, by),
    title: 'Carta de condução',
    description: '',
    status: 'planned',
    priority: 'none',
    startDate: null,
    dueDate: null,
  }
}

function inboxDoc(workspaceId: string, id: string, by: string, url: string | null = null) {
  return {
    ...base(workspaceId, id, by),
    text: 'Vaga interessante',
    url,
    kind: 'note',
    processedTaskId: null,
  }
}

describe('tarefas: criação', () => {
  it('editor cria tarefa válida com autoria própria', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(db, 'workspaces/ws1/tasks/t2'), taskDoc('ws1', 't2', 'bob')))
  })

  it('viewer não cria tarefa', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/tasks/t2'), taskDoc('ws1', 't2', 'carol')))
  })

  it('não é possível se passar por outra pessoa como autora', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/tasks/t2'), taskDoc('ws1', 't2', 'alice')))
  })

  it('título vazio ou longo demais é recusado', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/tasks/t2'), taskDoc('ws1', 't2', 'bob', '')))
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/t3'), taskDoc('ws1', 't3', 'bob', 'x'.repeat(201))),
    )
  })

  it('descrição: editor cria e edita até 5000 caracteres; acima disso e viewer são recusados', async () => {
    const db = env.authenticatedContext('bob').firestore()
    const task = doc(db, 'workspaces/ws1/tasks/t2')
    await assertSucceeds(
      setDoc(task, { ...taskDoc('ws1', 't2', 'bob'), description: 'Levar documentos' }),
    )
    const edit = { version: 1, updatedBy: 'bob', updatedAt: LATER }
    await assertFails(updateDoc(task, { ...edit, description: 'x'.repeat(5001) }))
    await assertSucceeds(updateDoc(task, { ...edit, description: 'x'.repeat(5000) }))

    const viewer = env.authenticatedContext('carol').firestore()
    await assertFails(
      updateDoc(doc(viewer, 'workspaces/ws1/tasks/t2'), {
        description: 'Outro texto',
        version: 2,
        updatedBy: 'carol',
        updatedAt: LATER,
      }),
    )
  })

  it('status fora do Kanban padrão é recusado', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/t2'), {
        ...taskDoc('ws1', 't2', 'bob'),
        status: 'inbox',
      }),
    )
  })

  it('campo fora do contrato é recusado', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/t2'), { ...taskDoc('ws1', 't2', 'bob'), owner: 'bob' }),
    )
  })

  it('data de prazo precisa ser civil AAAA-MM-DD', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'workspaces/ws1/tasks/t2'), {
        ...taskDoc('ws1', 't2', 'bob'),
        dueDate: '2026-12-31',
      }),
    )
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/t3'), {
        ...taskDoc('ws1', 't3', 'bob'),
        dueDate: '31/12/2026',
      }),
    )
  })

  it('projeto vinculado precisa existir no mesmo espaço', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'workspaces/ws1/tasks/t2'), {
        ...taskDoc('ws1', 't2', 'bob'),
        projectId: 'p1',
      }),
    )
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/t3'), {
        ...taskDoc('ws1', 't3', 'bob'),
        projectId: 'inexistente',
      }),
    )
  })

  it('não cria tarefa já com versão ou lixeira preenchidas', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/t2'), { ...taskDoc('ws1', 't2', 'bob'), version: 3 }),
    )
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/t3'), {
        ...taskDoc('ws1', 't3', 'bob'),
        state: 'deleted',
        deletedAt: NOW,
      }),
    )
  })
})

describe('tarefas: atualização e concorrência', () => {
  it('atualização incrementa a versão exatamente em 1', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        status: 'doing',
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
      }),
    )
  })

  it('pular versões é recusado (escrita concorrente sem checagem)', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        status: 'doing',
        version: 5,
        updatedBy: 'bob',
      }),
    )
  })

  it('não se pode trocar autoria nem a origem', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        createdBy: 'bob',
        version: 1,
        updatedBy: 'bob',
      }),
    )
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        origin: 'inbox',
        version: 1,
        updatedBy: 'bob',
      }),
    )
  })

  it('não se pode mudar a tarefa de espaço', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        workspaceId: 'ws2',
        version: 1,
        updatedBy: 'bob',
      }),
    )
  })

  it('updatedBy precisa ser quem escreveu', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        status: 'doing',
        version: 1,
        updatedBy: 'alice',
      }),
    )
  })
})

describe('lixeira e restauração', () => {
  it('enviar para a lixeira exige deletedAt; restaurar limpa deletedAt', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        state: 'deleted',
        version: 1,
        updatedBy: 'bob',
      }),
    )
    await assertSucceeds(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        state: 'deleted',
        deletedAt: LATER,
        version: 1,
        updatedBy: 'bob',
      }),
    )
    await assertSucceeds(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        state: 'active',
        deletedAt: null,
        version: 2,
        updatedBy: 'bob',
      }),
    )
  })

  it('exclusão física continua negada, inclusive para o dono', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(deleteDoc(doc(db, 'workspaces/ws1/tasks/t1')))
  })
})

describe('projetos e caixa de entrada', () => {
  it('editor cria projeto; viewer só lê', async () => {
    const editor = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      setDoc(doc(editor, 'workspaces/ws1/projects/p2'), projectDoc('ws1', 'p2', 'bob')),
    )
    const viewer = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDoc(doc(viewer, 'workspaces/ws1/projects/p1')))
    await assertFails(
      setDoc(doc(viewer, 'workspaces/ws1/projects/p3'), projectDoc('ws1', 'p3', 'carol')),
    )
  })

  it('captura só aceita links http(s)', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      setDoc(
        doc(db, 'workspaces/ws1/inboxItems/i1'),
        inboxDoc('ws1', 'i1', 'bob', 'https://exemplo.com/vaga'),
      ),
    )
    await assertFails(
      setDoc(
        doc(db, 'workspaces/ws1/inboxItems/i2'),
        inboxDoc('ws1', 'i2', 'bob', 'javascript:alert(1)'),
      ),
    )
  })

  it('item de outro espaço ou de pessoa sem vínculo é negado', async () => {
    const outsider = env.authenticatedContext('dave').firestore()
    await assertFails(
      setDoc(doc(outsider, 'workspaces/ws1/inboxItems/i3'), inboxDoc('ws1', 'i3', 'dave')),
    )
    await assertFails(getDoc(doc(outsider, 'workspaces/ws1/tasks/t1')))
  })
})

describe('tarefas: dependências (blockedBy)', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), 'workspaces/ws1/tasks/t2'),
        taskDoc('ws1', 't2', 'alice', 'Outra'),
      )
    })
  })

  it('editor define dependências válidas de outra tarefa do espaço', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        blockedBy: ['t2'],
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
      }),
    )
  })

  it('tarefa não pode bloquear a si mesma', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        blockedBy: ['t1'],
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
      }),
    )
  })

  it('lista acima de 50 dependências e tipo que não é lista são recusados', async () => {
    const db = env.authenticatedContext('bob').firestore()
    const many = Array.from({ length: 51 }, (_, index) => `x${index}`)
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        blockedBy: many,
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
      }),
    )
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        blockedBy: 't2',
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
      }),
    )
  })

  it('viewer não altera dependências', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        blockedBy: ['t2'],
        version: 1,
        updatedBy: 'carol',
        updatedAt: LATER,
      }),
    )
  })
})

describe('tarefas: repetição (recurrence)', () => {
  function edit(db: Firestore, changes: Record<string, unknown>) {
    return updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
      version: 1,
      updatedBy: 'bob',
      updatedAt: LATER,
      ...changes,
    })
  }

  it('editor repete tarefa com prazo', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      edit(db, { dueDate: '2026-12-20', recurrence: { unit: 'week', interval: 1 } }),
    )
  })

  it('repetição sem prazo é recusada', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(edit(db, { recurrence: { unit: 'week', interval: 1 } }))
  })

  it('unidade desconhecida, chave extra e intervalo fora de 1 a 365 são recusados', async () => {
    const db = env.authenticatedContext('bob').firestore()
    const dueDate = '2026-12-20'
    await assertFails(edit(db, { dueDate, recurrence: { unit: 'year', interval: 1 } }))
    await assertFails(edit(db, { dueDate, recurrence: { unit: 'day', interval: 1, extra: true } }))
    await assertFails(edit(db, { dueDate, recurrence: { unit: 'day', interval: 0 } }))
    await assertFails(edit(db, { dueDate, recurrence: { unit: 'day', interval: 366 } }))
  })

  it('remover repetição (null) continua permitido', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(edit(db, { recurrence: null }))
  })
})

describe('tarefas: capa, etiquetas e progresso (ADR-093)', () => {
  const cover = {
    id: 'a1',
    name: 'praia.jpg',
    contentType: 'image/jpeg',
    size: 10,
    path: 'workspaces/ws1/attachments/a1/praia.jpg',
    thumbPath: 'workspaces/ws1/attachments/a1/miniatura-a1.jpg',
    uploadedAt: NOW,
  }
  const labels = (total: number) =>
    Array.from({ length: total }, (_, index) => ({ name: `e${index}`, color: 'teal' }))
  const steps = (total: number) =>
    Array.from({ length: total }, (_, index) => ({ id: `p${index}`, text: 'Passo', done: false }))

  function edit(uid: string, changes: Record<string, unknown>) {
    const db = env.authenticatedContext(uid).firestore()
    return updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
      version: 1,
      updatedBy: uid,
      updatedAt: LATER,
      ...changes,
    })
  }

  it('editor grava os quatro campos numa tarefa antiga, que não os tinha', async () => {
    await assertSucceeds(
      edit('bob', { cover, labels: labels(5), checklist: steps(30), progress: 40 }),
    )
  })

  it('leitor não grava', async () => {
    await assertFails(edit('carol', { progress: 40 }))
  })

  it('capa de outro espaço, de outro tipo ou com chave extra é recusada', async () => {
    await assertFails(
      edit('bob', { cover: { ...cover, path: 'workspaces/ws2/attachments/a1/praia.jpg' } }),
    )
    await assertFails(edit('bob', { cover: { ...cover, contentType: 'application/pdf' } }))
    await assertFails(edit('bob', { cover: { ...cover, link: 'https://exemplo.pt' } }))
    await assertFails(edit('bob', { cover: 'https://exemplo.pt/capa.jpg' }))
  })

  it('listas acima do limite e porcentagem fora de 0 a 100 são recusadas', async () => {
    await assertFails(edit('bob', { labels: labels(6) }))
    await assertFails(edit('bob', { checklist: steps(31) }))
    await assertFails(edit('bob', { progress: 101 }))
    await assertFails(edit('bob', { progress: -1 }))
    await assertFails(edit('bob', { progress: '40' }))
  })
})

describe('tarefas: posição na coluna (ADR-094)', () => {
  function edit(uid: string, order: unknown) {
    const db = env.authenticatedContext(uid).firestore()
    return updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
      version: 1,
      updatedBy: uid,
      updatedAt: LATER,
      order,
    })
  }

  it('editor grava um número; leitor, texto e valor sem limite são recusados', async () => {
    await assertFails(edit('carol', 1))
    await assertFails(edit('bob', '1'))
    await assertFails(edit('bob', 1e13))
    await assertFails(edit('bob', Infinity))
    await assertFails(edit('bob', NaN))
    await assertSucceeds(edit('bob', -512.5))
  })

  it('100 tarefas de projetos diferentes são reordenadas numa gravação só', async () => {
    const ids = Array.from({ length: 100 }, (_, index) => `ordem${index}`)
    await env.withSecurityRulesDisabled(async (context) => {
      const admin = writeBatch(context.firestore())
      for (const id of ids)
        admin.set(doc(context.firestore(), `workspaces/ws1/tasks/${id}`), {
          ...taskDoc('ws1', id, 'alice'),
          projectId: `projeto-${id}`,
        })
      await admin.commit()
    })
    const db = env.authenticatedContext('bob').firestore()
    const batch = writeBatch(db)
    ids.forEach((id, index) =>
      batch.update(doc(db, `workspaces/ws1/tasks/${id}`), {
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
        order: index * 1024,
      }),
    )
    await assertSucceeds(batch.commit())
  })

  it('trocar para um projeto que não existe continua recusado', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/t1'), {
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
        projectId: 'inexistente',
      }),
    )
  })
})

describe('tarefas: histórico de versões', () => {
  function entry(version: number, by = 'alice') {
    return {
      version,
      title: 'Compras',
      description: '',
      status: 'todo',
      priority: 'none',
      projectId: null,
      dueDate: null,
      estimateMinutes: null,
      state: 'active',
      deletedAt: null,
      updatedBy: by,
      updatedAt: NOW,
    }
  }

  it('editor grava a versão substituída quando ela é a atual', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(db, 'workspaces/ws1/tasks/t1/history/0'), entry(0)))
  })

  it('versão que não é a atual é recusada', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/tasks/t1/history/3'), entry(3)))
  })

  it('viewer não grava histórico', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/tasks/t1/history/0'), entry(0, 'carol')))
  })

  it('membro lê o histórico; quem não é membro não lê', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/tasks/t1/history/0'), entry(0))
    })
    await assertSucceeds(
      getDoc(
        doc(env.authenticatedContext('carol').firestore(), 'workspaces/ws1/tasks/t1/history/0'),
      ),
    )
    await assertFails(
      getDoc(doc(env.authenticatedContext('eve').firestore(), 'workspaces/ws1/tasks/t1/history/0')),
    )
  })

  it('entrada do histórico não pode ser alterada nem apagada', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/tasks/t1/history/0'), entry(0))
    })
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(updateDoc(doc(db, 'workspaces/ws1/tasks/t1/history/0'), { title: 'Outra' }))
    await assertFails(deleteDoc(doc(db, 'workspaces/ws1/tasks/t1/history/0')))
  })
})

describe('modelos de projeto do usuário', () => {
  function template(overrides: Record<string, unknown> = {}) {
    return {
      ...base('ws1', 'm1', 'bob'),
      name: 'Festa',
      description: '',
      tasks: ['Convites', 'Bolo'],
      searchKey: 'festa',
      ...overrides,
    }
  }

  it('editor cria modelo válido', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(db, 'workspaces/ws1/projectTemplates/m1'), template()))
  })

  it('viewer não cria modelo', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/projectTemplates/m1'), template()))
  })

  it('modelo sem tarefas, com tarefas demais ou sem nome é recusado', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/projectTemplates/m1'), template({ tasks: [] })),
    )
    const many = Array.from({ length: 51 }, (_, i) => `T${i}`)
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/projectTemplates/m2'), template({ tasks: many })),
    )
    await assertFails(setDoc(doc(db, 'workspaces/ws1/projectTemplates/m3'), template({ name: '' })))
  })

  it('exclusão física é negada; atualização incrementa a versão', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'workspaces/ws1/projectTemplates/m1'), template())
    })
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(deleteDoc(doc(db, 'workspaces/ws1/projectTemplates/m1')))
    await assertSucceeds(
      updateDoc(doc(db, 'workspaces/ws1/projectTemplates/m1'), {
        name: 'Festa de aniversário',
        version: 1,
        updatedBy: 'bob',
        updatedAt: LATER,
      }),
    )
  })
})

describe('histórico de projetos e de itens da caixa', () => {
  it('editor grava versão de projeto só quando ela é a atual', async () => {
    const db = env.authenticatedContext('bob').firestore()
    const project = {
      version: 0,
      title: 'Projeto antigo',
      description: '',
      status: 'planned',
      priority: 'none',
      startDate: null,
      dueDate: null,
      state: 'active',
      deletedAt: null,
      updatedBy: 'alice',
      updatedAt: NOW,
    }
    await assertSucceeds(setDoc(doc(db, 'workspaces/ws1/projects/p1/history/0'), project))
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/projects/p1/history/4'), { ...project, version: 4 }),
    )
    await assertFails(
      setDoc(
        doc(env.authenticatedContext('carol').firestore(), 'workspaces/ws1/projects/p1/history/0'),
        project,
      ),
    )
  })

  it('editor grava versão de item da caixa; viewer não lê nem grava', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), 'workspaces/ws1/inboxItems/i1'),
        inboxDoc('ws1', 'i1', 'alice'),
      )
    })
    const item = {
      version: 0,
      text: 'Ideia',
      url: null,
      kind: 'note',
      processedTaskId: null,
      state: 'active',
      deletedAt: null,
      updatedBy: 'alice',
      updatedAt: NOW,
    }
    const bob = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(bob, 'workspaces/ws1/inboxItems/i1/history/0'), item))
    await assertFails(
      setDoc(doc(bob, 'workspaces/ws1/inboxItems/i1/history/9'), { ...item, version: 9 }),
    )
    await assertFails(
      getDoc(
        doc(env.authenticatedContext('eve').firestore(), 'workspaces/ws1/inboxItems/i1/history/0'),
      ),
    )
  })
})
