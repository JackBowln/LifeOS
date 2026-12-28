import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'

const rules = readFileSync(join(import.meta.dirname, '../../firestore.rules'), 'utf8')

const NOW = '2026-12-17T10:00:00.000Z'

let env: RulesTestEnvironment

/** Tarefa válida como o cliente grava (campos completos, versão 0). */
function taskDoc(workspaceId: string, id: string, by: string, title = 'Compras') {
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
    deletedAt: null,
  }
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-lifeos-spaces', firestore: { rules } })
})

afterAll(async () => {
  await env.cleanup()
})

/** Dados de teste criados pelo "servidor" (regras desligadas), como o Admin SDK faria. */
async function seed(): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const shared = {
      type: 'shared',
      name: 'Família',
      createdAt: NOW,
      updatedAt: NOW,
      schemaVersion: 1,
    }
    const personal = {
      type: 'personal',
      name: 'Pessoal',
      createdAt: NOW,
      updatedAt: NOW,
      schemaVersion: 1,
    }
    await setDoc(doc(db, 'workspaces/personal-alice'), {
      ...personal,
      id: 'personal-alice',
      ownerUid: 'alice',
    })
    await setDoc(doc(db, 'workspaces/personal-alice/members/alice'), {
      uid: 'alice',
      role: 'owner',
    })
    await setDoc(doc(db, 'workspaces/ws1'), { ...shared, id: 'ws1', ownerUid: 'alice' })
    await setDoc(doc(db, 'workspaces/ws1/members/alice'), { uid: 'alice', role: 'owner' })
    await setDoc(doc(db, 'workspaces/ws1/members/bob'), { uid: 'bob', role: 'editor' })
    await setDoc(doc(db, 'workspaces/ws1/members/carol'), { uid: 'carol', role: 'viewer' })
    await setDoc(doc(db, 'workspaces/ws1/tasks/r1'), taskDoc('ws1', 'r1', 'alice'))
    await setDoc(doc(db, 'users/alice/memberships/ws1'), { workspaceId: 'ws1', role: 'owner' })
    await setDoc(doc(db, 'users/alice/preferences/current'), { schemaVersion: 1, theme: 'dark' })
    await setDoc(doc(db, 'invites/abc'), {
      workspaceId: 'ws1',
      emailLower: 'dave@example.com',
      role: 'viewer',
    })
    await setDoc(doc(db, 'securityAudit/a1'), { action: 'invite.created' })
  })
}

beforeEach(async () => {
  await env.clearFirestore()
  await seed()
})

describe('isolamento de espaço pessoal (A/B)', () => {
  it('dono lê o próprio espaço pessoal', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertSucceeds(getDoc(doc(db, 'workspaces/personal-alice')))
  })

  it('outro usuário não lê o espaço pessoal de alice, nem por URL direta', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(db, 'workspaces/personal-alice')))
    await assertFails(getDoc(doc(db, 'workspaces/personal-alice/members/alice')))
  })

  it('visitante anônimo não lê nenhum espaço', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'workspaces/ws1')))
  })

  it('preferências e índices de outro usuário são privados', async () => {
    const bob = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(bob, 'users/alice/preferences/current')))
    await assertFails(getDoc(doc(bob, 'users/alice/memberships/ws1')))
    await assertFails(
      setDoc(doc(bob, 'users/alice/preferences/current'), { schemaVersion: 1, theme: 'light' }),
    )
  })
})

describe('acesso por papel em espaço compartilhado', () => {
  it('viewer lê tarefas e membros', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertSucceeds(getDoc(doc(db, 'workspaces/ws1')))
    await assertSucceeds(getDoc(doc(db, 'workspaces/ws1/tasks/r1')))
    await assertSucceeds(getDocs(collection(db, 'workspaces/ws1/members')))
  })

  it('viewer não cria nem altera tarefas', async () => {
    const db = env.authenticatedContext('carol').firestore()
    await assertFails(setDoc(doc(db, 'workspaces/ws1/tasks/r2'), taskDoc('ws1', 'r2', 'carol')))
    await assertFails(
      updateDoc(doc(db, 'workspaces/ws1/tasks/r1'), {
        title: 'Mercado',
        version: 1,
        updatedBy: 'carol',
      }),
    )
  })

  it('editor cria e altera tarefas', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'workspaces/ws1/tasks/r2'), taskDoc('ws1', 'r2', 'bob', 'Tarefa')),
    )
    await assertSucceeds(
      updateDoc(doc(db, 'workspaces/ws1/tasks/r1'), {
        title: 'Mercado',
        searchKey: 'mercado',
        version: 1,
        updatedBy: 'bob',
      }),
    )
  })

  it('tarefa não pode ser gravada com workspaceId de outro espaço (sem mudar de espaço)', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/tasks/r3'), taskDoc('personal-alice', 'r3', 'bob')),
    )
  })

  it('ninguém apaga tarefas fisicamente (exclusão é lógica)', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(deleteDoc(doc(db, 'workspaces/ws1/tasks/r1')))
  })

  it('pessoa sem vínculo com o espaço não lê nem escreve tarefas', async () => {
    const db = env.authenticatedContext('dave').firestore()
    await assertFails(getDoc(doc(db, 'workspaces/ws1/tasks/r1')))
    await assertFails(setDoc(doc(db, 'workspaces/ws1/tasks/r9'), taskDoc('ws1', 'r9', 'dave')))
  })

  it('membro removido perde leitura e escrita imediatamente', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'workspaces/ws1/members/carol'))
    })
    const db = env.authenticatedContext('carol').firestore()
    await assertFails(getDoc(doc(db, 'workspaces/ws1/tasks/r1')))
    await assertFails(getDoc(doc(db, 'workspaces/ws1')))
  })
})

describe('controle de papéis: o cliente nunca se concede acesso', () => {
  it('editor não se promove a owner pela coleção de membros', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(updateDoc(doc(db, 'workspaces/ws1/members/bob'), { role: 'owner' }))
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/members/dave'), { uid: 'dave', role: 'owner' }),
    )
  })

  it('owner também não altera o espaço, membros, convites ou auditoria pelo cliente', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(updateDoc(doc(db, 'workspaces/ws1'), { name: 'Outro nome' }))
    await assertFails(setDoc(doc(db, 'workspaces/ws2'), { id: 'ws2', type: 'shared', name: 'x' }))
    await assertFails(
      setDoc(doc(db, 'workspaces/ws1/members/dave'), { uid: 'dave', role: 'viewer' }),
    )
    await assertFails(getDoc(doc(db, 'invites/abc')))
    await assertFails(setDoc(doc(db, 'invites/novo'), { workspaceId: 'ws1', role: 'owner' }))
    await assertFails(getDoc(doc(db, 'securityAudit/a1')))
  })

  it('índice de espaços do usuário é leitura apenas e escrito só pelo servidor', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertSucceeds(getDoc(doc(db, 'users/alice/memberships/ws1')))
    await assertFails(
      setDoc(doc(db, 'users/alice/memberships/ws9'), { workspaceId: 'ws9', role: 'owner' }),
    )
  })
})

describe('perfil e preferências do usuário', () => {
  it('usuário edita o próprio perfil e as próprias preferências', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      updateDoc(doc(db, 'users/alice'), { displayName: 'Vinicius', updatedAt: NOW }).catch(
        async () =>
          setDoc(doc(db, 'users/alice'), {
            displayName: 'Vinicius',
            schemaVersion: 1,
            createdAt: NOW,
          }),
      ),
    )
    await assertSucceeds(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        locale: 'pt-BR',
        timeZone: 'Europe/Lisbon',
        currency: 'EUR',
        theme: 'dark',
        firstDayOfWeek: 'monday',
        shortcutsEnabled: true,
        sidebarCollapsed: false,
      }),
    )
  })

  it('preferências não aceitam campos fora do contrato', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        theme: 'dark',
        isAdmin: true,
      }),
    )
  })

  it('disposição do Hoje é uma lista de até 20 blocos, com folga para cartões novos', async () => {
    const db = env.authenticatedContext('alice').firestore()
    const layout = [
      'atrasadas',
      'hoje',
      'caixa',
      'projetos',
      'musica',
      'urgentes',
      'habitos',
      'despesas',
      'folgas',
      'preferencias',
      'github',
    ].map((id) => ({ id, visible: true, width: 1 }))
    await assertSucceeds(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        todayLayout: layout,
      }),
    )
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        todayLayout: [...layout, ...layout],
      }),
    )
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        todayLayout: 'quebrado',
      }),
    )
  })

  it('filtros salvos são uma lista de até 20 itens', async () => {
    const db = env.authenticatedContext('alice').firestore()
    const filter = {
      id: 'f1',
      name: 'Contas',
      workspaceId: 'alice-space',
      view: 'table',
      query: 'conta',
      priority: 'all',
      projectId: null,
    }
    await assertSucceeds(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        savedTaskFilters: [filter],
      }),
    )
    const many = Array.from({ length: 21 }, (_, i) => ({ ...filter, id: `f${i}` }))
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        savedTaskFilters: many,
      }),
    )
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        savedTaskFilters: 'quebrado',
      }),
    )
  })

  it('regras de aviso desativadas são uma lista de até 20 ids', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        disabledAlertRules: ['prazo-amanha', 'caixa-parada'],
      }),
    )
    const many = Array.from({ length: 21 }, (_, i) => `regra-${i}`)
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        disabledAlertRules: many,
      }),
    )
  })

  it('metas de prática são minutos por semana, só de leitura e violão (LIFE-37)', async () => {
    const db = env.authenticatedContext('alice').firestore()
    const save = (practiceGoals: unknown) =>
      setDoc(doc(db, 'users/alice/preferences/current'), { schemaVersion: 1, practiceGoals })
    await assertSucceeds(save({ leitura: 120, violao: null }))
    for (const invalid of [
      { leitura: 0 },
      { leitura: 10081 },
      { violao: '90' },
      { piano: 30 },
      [120],
      'x',
    ])
      await assertFails(save(invalid))
  })

  it('feriados têm até 2 países e 5 municipais, e só esses campos (LIFE-107)', async () => {
    const db = env.authenticatedContext('alice').firestore()
    const save = (holidays: unknown) =>
      setDoc(doc(db, 'users/alice/preferences/current'), { schemaVersion: 1, holidays })
    const local = Array.from({ length: 6 }, (_, i) => ({ day: `0${i + 1}-10`, name: `F${i}` }))
    await assertSucceeds(save({ countries: ['PT', 'BR'], local: local.slice(0, 5) }))
    await assertSucceeds(save({ countries: [], local: [] }))
    for (const invalid of [
      { countries: ['PT'], local },
      { countries: ['PT', 'BR', 'ES'], local: [] },
      { countries: ['PT'], local: [], cidade: 'x' },
      { countries: 'PT', local: [] },
      { countries: ['PT'] },
      ['PT'],
      'PT',
    ])
      await assertFails(save(invalid))
    // Outra conta não lê a escolha: o municipal pode revelar a cidade.
    const other = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(other, 'users/alice/preferences/current')))
  })

  it('colunas do Kanban são uma lista de até 5 itens', async () => {
    const db = env.authenticatedContext('alice').firestore()
    const column = { status: 'doing', color: 'info', hidden: false, wipLimit: 2 }
    await assertSucceeds(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        boardColumns: [column],
      }),
    )
    const many = Array.from({ length: 6 }, () => column)
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/current'), {
        schemaVersion: 1,
        boardColumns: many,
      }),
    )
  })

  it('preferências só existem no documento "current"', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(doc(db, 'users/alice/preferences/outro'), { schemaVersion: 1, theme: 'dark' }),
    )
  })

  it('não é possível ler perfis alheios', async () => {
    const db = env.authenticatedContext('bob').firestore()
    await assertFails(getDoc(doc(db, 'users/alice')))
  })
})
