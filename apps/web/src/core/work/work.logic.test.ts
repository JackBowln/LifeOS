import { describe, expect, it } from 'vitest'
import type { Task } from '@lifeos/contracts'
import {
  blockersOf,
  createsCycle,
  describeRecurrence,
  dueStateOf,
  nextDueDate,
  filterTasks,
  groupByStatus,
  placeInColumn,
  projectProgress,
  addDaysTo,
  taskProgress,
  tasksForView,
  timelineBarOf,
  timelinePositionOf,
  timelineRangeOf,
  titleFromText,
  todayIn,
} from './work.logic'

function task(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    workspaceId: 'ws1',
    state: 'active',
    createdBy: 'alice',
    updatedBy: 'alice',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    description: '',
    status: 'todo',
    priority: 'none',
    projectId: null,
    dueDate: null,
    estimateMinutes: null,
    completedAt: null,
    origin: 'manual',
    blockedBy: [],
    recurrence: null,
    cover: null,
    labels: [],
    checklist: [],
    progress: null,
    order: null,
    searchKey: overrides.title.toLowerCase(),
    deletedAt: null,
    ...overrides,
  }
}

describe('data de hoje no fuso do usuário', () => {
  it('respeita o fuso: 23:30 UTC já é 00:30 do dia seguinte em Lisboa (horário de verão)', () => {
    const instant = new Date('2026-06-30T23:30:00.000Z')
    expect(todayIn('Europe/Lisbon', instant)).toBe('2026-07-01')
    expect(todayIn('UTC', instant)).toBe('2026-06-30')
  })
})

describe('situação do prazo', () => {
  const today = '2026-12-17'

  it('classifica atrasada, para hoje, futura e sem prazo', () => {
    expect(dueStateOf({ status: 'todo', dueDate: '2026-12-16' }, today)).toBe('overdue')
    expect(dueStateOf({ status: 'todo', dueDate: today }, today)).toBe('today')
    expect(dueStateOf({ status: 'todo', dueDate: '2026-12-20' }, today)).toBe('upcoming')
    expect(dueStateOf({ status: 'todo', dueDate: null }, today)).toBe('none')
  })

  it('tarefa concluída nunca fica atrasada', () => {
    expect(dueStateOf({ status: 'done', dueDate: '2026-01-01' }, today)).toBe('done')
  })
})

describe('Kanban', () => {
  it('agrupa por coluna, ordena por prioridade e ignora itens na lixeira', () => {
    const tasks = [
      task({ id: 'a', title: 'Baixa', priority: 'low' }),
      task({ id: 'b', title: 'Alta', priority: 'high' }),
      task({
        id: 'c',
        title: 'Na lixeira',
        state: 'deleted',
        deletedAt: '2026-12-02T10:00:00.000Z',
      }),
      task({ id: 'd', title: 'Concluída', status: 'done' }),
    ]
    const groups = groupByStatus(tasks)
    expect(groups.todo.map((t) => t.id)).toEqual(['b', 'a'])
    expect(groups.done.map((t) => t.id)).toEqual(['d'])
    expect(
      Object.values(groups)
        .flat()
        .some((t) => t.id === 'c'),
    ).toBe(false)
  })
})

describe('busca e filtros', () => {
  const tasks = [
    task({
      id: '1',
      title: 'Renovação do passaporte',
      searchKey: 'renovacao do passaporte',
      priority: 'high',
    }),
    task({ id: '2', title: 'Comprar pão', searchKey: 'comprar pao', projectId: 'p1' }),
  ]

  it('encontra sem acento e sem diferença de maiúsculas', () => {
    expect(filterTasks(tasks, { query: 'RENOVACAO' }).map((t) => t.id)).toEqual(['1'])
    expect(filterTasks(tasks, { query: 'pão' }).map((t) => t.id)).toEqual(['2'])
  })

  it('exige todos os termos digitados', () => {
    expect(filterTasks(tasks, { query: 'comprar passaporte' })).toEqual([])
  })

  it('filtra por prioridade e projeto', () => {
    expect(filterTasks(tasks, { priority: 'high' }).map((t) => t.id)).toEqual(['1'])
    expect(filterTasks(tasks, { projectId: 'p1' }).map((t) => t.id)).toEqual(['2'])
  })
})

describe('progresso de projeto', () => {
  it('é concluídas / ativas, sem contar a lixeira', () => {
    const tasks = [
      task({ id: '1', title: 'a', projectId: 'p', status: 'done' }),
      task({ id: '2', title: 'b', projectId: 'p' }),
      task({
        id: '3',
        title: 'c',
        projectId: 'p',
        state: 'deleted',
        deletedAt: '2026-12-02T10:00:00.000Z',
      }),
    ]
    expect(projectProgress('p', tasks)).toEqual({ done: 1, total: 2, percent: 50 })
  })

  it('sem tarefas não inventa percentual', () => {
    expect(projectProgress('p', [])).toEqual({ done: 0, total: 0, percent: null })
  })
})

describe('título a partir da captura', () => {
  it('usa a primeira linha não vazia, limitada a 200 caracteres', () => {
    expect(titleFromText('\n  Ligar para a escola  \nDetalhes')).toBe('Ligar para a escola')
    expect(titleFromText('x'.repeat(300))).toHaveLength(200)
    expect(titleFromText('   ')).toBe('Tarefa sem título')
  })
})

describe('dependências entre tarefas', () => {
  it('bloqueadores são só dependências ativas e não concluídas', () => {
    const open = task({ id: 'a', title: 'Abrir', status: 'doing' })
    const done = task({ id: 'b', title: 'Pronta', status: 'done' })
    const trashed = task({ id: 'c', title: 'Lixo', state: 'deleted' })
    const me = task({ id: 'me', title: 'Eu', blockedBy: ['a', 'b', 'c', 'ausente'] })
    const blockers = blockersOf(me, [open, done, trashed, me])
    expect(blockers.map((item) => item.id)).toEqual(['a'])
  })

  it('sem dependências não há bloqueio', () => {
    expect(blockersOf(task({ id: 'x', title: 'X' }), [])).toEqual([])
  })

  it('detecta auto-referência e ciclos indiretos', () => {
    const b = task({ id: 'b', title: 'B', blockedBy: ['c'] })
    const c = task({ id: 'c', title: 'C', blockedBy: [] })
    expect(createsCycle('a', ['a'], [])).toBe(true)
    // a bloqueada por b; b bloqueada por c. Fazer c bloqueada por a fecharia o ciclo.
    expect(createsCycle('c', ['a'], [b, c, task({ id: 'a', title: 'A', blockedBy: ['b'] })])).toBe(
      true,
    )
  })

  it('aceita dependências que não fecham ciclo, mesmo com grafo profundo', () => {
    const tasks = [
      task({ id: 'b', title: 'B', blockedBy: ['c'] }),
      task({ id: 'c', title: 'C', blockedBy: ['d'] }),
      task({ id: 'd', title: 'D' }),
    ]
    expect(createsCycle('a', ['b', 'd'], tasks)).toBe(false)
  })

  it('considera dependências na lixeira ao detectar ciclo', () => {
    const trashed = task({ id: 'b', title: 'B', state: 'deleted', blockedBy: ['a'] })
    expect(createsCycle('a', ['b'], [trashed])).toBe(true)
  })
})

describe('repetição de tarefas', () => {
  it('avança um dia, uma semana ou N semanas, atravessando meses e anos', () => {
    expect(nextDueDate('2026-12-31', { unit: 'day', interval: 1 })).toBe('2027-01-01')
    expect(nextDueDate('2026-12-17', { unit: 'week', interval: 2 })).toBe('2026-12-31')
    expect(nextDueDate('2026-12-25', { unit: 'week', interval: 2 })).toBe('2027-01-08')
  })

  it('avança meses limitando o dia ao fim do mês de destino', () => {
    expect(nextDueDate('2027-01-31', { unit: 'month', interval: 1 })).toBe('2027-02-28')
    expect(nextDueDate('2027-12-31', { unit: 'month', interval: 1 })).toBe('2028-01-31')
    expect(nextDueDate('2027-01-31', { unit: 'month', interval: 13 })).toBe('2028-02-29')
    expect(nextDueDate('2026-12-05', { unit: 'month', interval: 3 })).toBe('2027-03-05')
  })

  it('descreve a repetição em português', () => {
    expect(describeRecurrence({ unit: 'day', interval: 1 })).toBe('Todo dia')
    expect(describeRecurrence({ unit: 'week', interval: 1 })).toBe('Toda semana')
    expect(describeRecurrence({ unit: 'month', interval: 2 })).toBe('A cada 2 meses')
  })
})

describe('visões de lista de tarefas', () => {
  const TODAY = '2026-12-17'
  const tasks = [
    task({ id: 'a', title: 'Atrasada', dueDate: '2026-12-10' }),
    task({ id: 'b', title: 'Hoje', dueDate: TODAY }),
    task({ id: 'c', title: 'Em sete dias', dueDate: '2026-12-24' }),
    task({ id: 'd', title: 'Depois da janela', dueDate: '2026-12-25' }),
    task({ id: 'e', title: 'Sem prazo' }),
    task({ id: 'f', title: 'Aguardando', status: 'waiting', dueDate: '2026-12-30' }),
    task({ id: 'g', title: 'Concluída atrasada', status: 'done', dueDate: '2026-12-01' }),
    task({
      id: 'h',
      title: 'Na lixeira',
      state: 'deleted',
      dueDate: TODAY,
      deletedAt: '2026-12-16T10:00:00.000Z',
    }),
  ]
  const titles = (list: Task[]) => list.map((item) => item.title)

  it('soma dias em datas civis, inclusive com virada de mês', () => {
    expect(addDaysTo(TODAY, 7)).toBe('2026-12-24')
    expect(addDaysTo('2026-12-28', 7)).toBe('2027-01-04')
  })

  it('Próximas: hoje e os 7 dias seguintes, sem concluídas', () => {
    expect(titles(tasksForView('upcoming', tasks, TODAY))).toEqual(['Hoje', 'Em sete dias'])
  })

  it('Atrasadas: prazo vencido e não concluída', () => {
    expect(titles(tasksForView('overdue', tasks, TODAY))).toEqual(['Atrasada'])
  })

  it('Aguardando: somente o status "Aguardando"', () => {
    expect(titles(tasksForView('waiting', tasks, TODAY))).toEqual(['Aguardando'])
  })

  it('Backlog: abertas sem prazo', () => {
    expect(titles(tasksForView('backlog', tasks, TODAY))).toEqual(['Sem prazo'])
  })

  it('Lista: todas as tarefas ativas, por prazo (sem prazo por último)', () => {
    expect(titles(tasksForView('list', tasks, TODAY))).toEqual([
      'Concluída atrasada',
      'Atrasada',
      'Hoje',
      'Em sete dias',
      'Depois da janela',
      'Aguardando',
      'Sem prazo',
    ])
  })

  it('Tabela: mesmas tarefas e ordem da Lista (a edição é feita na tela)', () => {
    expect(titles(tasksForView('table', tasks, TODAY))).toEqual(
      titles(tasksForView('list', tasks, TODAY)),
    )
  })

  it('nunca inclui tarefas na lixeira', () => {
    for (const view of ['list', 'table', 'upcoming', 'overdue', 'waiting', 'backlog'] as const) {
      expect(titles(tasksForView(view, tasks, TODAY))).not.toContain('Na lixeira')
    }
  })
})

describe('linha do tempo de projetos', () => {
  const range = { start: '2026-12-01', end: '2026-12-31' }

  it('posiciona datas proporcionalmente e limita o intervalo', () => {
    expect(timelinePositionOf('2026-12-01', range)).toBe(0)
    expect(timelinePositionOf('2026-12-31', range)).toBe(100)
    expect(timelinePositionOf('2026-12-16', range)).toBe(50)
    expect(timelinePositionOf('2026-11-20', range)).toBe(0)
  })

  it('barra vai do início ao prazo; projeto com uma data vira marcador; sem datas não tem barra', () => {
    const bar = timelineBarOf({ startDate: '2026-12-11', dueDate: '2026-12-21' }, range)
    expect(bar?.left).toBeCloseTo(33.33, 1)
    expect(bar?.width).toBeCloseTo(33.33, 1)
    expect(timelineBarOf({ startDate: null, dueDate: '2026-12-21' }, range)?.width).toBe(1.5)
    expect(timelineBarOf({ startDate: null, dueDate: null }, range)).toBeNull()
  })

  it('intervalo cobre todos os projetos e hoje; sem datas usa hoje ± 7 dias', () => {
    expect(
      timelineRangeOf(
        [
          { startDate: '2026-12-05', dueDate: '2027-01-10' },
          { startDate: null, dueDate: null },
        ],
        '2026-12-17',
      ),
    ).toEqual({ start: '2026-12-05', end: '2027-01-10' })
    expect(timelineRangeOf([], '2026-12-17')).toEqual({ start: '2026-12-10', end: '2026-12-24' })
  })
})

describe('progresso do cartão (ADR-093)', () => {
  const step = (id: string, done: boolean) => ({ id, text: id, done })

  it('sem checklist nem porcentagem não há progresso', () => {
    expect(taskProgress({ checklist: [], progress: null })).toBeNull()
  })

  it('porcentagem zero é um progresso, não ausência dele', () => {
    expect(taskProgress({ checklist: [], progress: 0 })).toEqual({ percent: 0, text: '0%' })
  })

  it('com checklist, vale a checklist', () => {
    const checklist = [step('a', true), step('b', false), step('c', false)]
    expect(taskProgress({ checklist, progress: 90 })).toEqual({ percent: 33, text: '1 de 3' })
  })
})

describe('posição manual na coluna (ADR-094)', () => {
  const card = (id: string, order: number | null = null) => task({ id, title: id, order })
  /** Aplica as posições e devolve a ordem que a tela mostra. */
  function placed(column: Task[], id: string, beforeId: string | null, afterId: string | null) {
    const writes = placeInColumn(column, id, { beforeId, afterId })
    const orders = new Map(writes.map((write) => [write.id, write.order]))
    const next = column.map((item) => ({ ...item, order: orders.get(item.id) ?? item.order }))
    return { count: writes.length, ids: groupByStatus(next).todo.map((item) => item.id) }
  }

  it('sem posição manual, vale a ordem automática; as manuais vêm antes', () => {
    const urgent = task({ id: 'urgente', title: 'urgente', priority: 'high' })
    expect(groupByStatus([card('b'), urgent, card('a')]).todo.map((t) => t.id)).toEqual([
      'urgente',
      'a',
      'b',
    ])
    expect(groupByStatus([urgent, card('b', 5), card('a', 9)]).todo.map((t) => t.id)).toEqual([
      'b',
      'a',
      'urgente',
    ])
  })

  it('levar ao topo grava só o cartão', () => {
    expect(placed([card('a'), card('b'), card('c')], 'c', 'a', null)).toEqual({
      count: 1,
      ids: ['c', 'a', 'b'],
    })
  })

  it('no meio de uma coluna automática, grava só o cartão e os que ficam acima', () => {
    expect(placed([card('a'), card('b'), card('c'), card('d')], 'a', 'c', 'b')).toEqual({
      count: 2,
      ids: ['b', 'a', 'c', 'd'],
    })
  })

  it('entre dois cartões com posição, grava só o cartão', () => {
    expect(placed([card('a', 0), card('b', 10), card('c', 20)], 'c', 'b', 'a')).toEqual({
      count: 1,
      ids: ['a', 'c', 'b'],
    })
  })

  it('sem espaço entre os vizinhos, numera de novo só os que têm posição', () => {
    expect(placed([card('a', 1), card('b', 1), card('c', 1), card('d')], 'c', 'b', 'a')).toEqual({
      count: 3,
      ids: ['a', 'c', 'b', 'd'],
    })
  })

  it('no fim da lista filtrada, fica logo depois do último cartão visível', () => {
    expect(placed([card('a'), card('b'), card('oculto')], 'a', null, 'b').ids).toEqual([
      'b',
      'a',
      'oculto',
    ])
  })
})
