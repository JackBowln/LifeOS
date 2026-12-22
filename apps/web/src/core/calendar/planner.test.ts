import { describe, expect, it } from 'vitest'
import type { Task } from '@lifeos/contracts'
import { busyMinutesOn, planDay } from './planner'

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
    estimateMinutes: 60,
    completedAt: null,
    origin: 'manual',
    blockedBy: [],
    cover: null,
    labels: [],
    checklist: [],
    progress: null,
    order: null,
    recurrence: null,
    searchKey: overrides.title.toLowerCase(),
    deletedAt: null,
    ...overrides,
  }
}

const at = (hour: number, minute = 0) => hour * 60 + minute

describe('planejador de um dia', () => {
  it('encaixa tarefas em sequência a partir do início da janela, com pausa entre blocos', () => {
    const result = planDay(
      [
        task({ id: 'a', title: 'Relatório', estimateMinutes: 60, dueDate: '2026-12-17' }),
        task({ id: 'b', title: 'Email', estimateMinutes: 30, dueDate: '2026-12-18' }),
      ],
      [],
    )
    expect(result.blocks).toEqual([
      { taskId: 'a', title: 'Relatório', start: at(9), end: at(10) },
      { taskId: 'b', title: 'Email', start: at(10, 10), end: at(10, 40) },
    ])
    expect(result.unscheduled).toEqual([])
  })

  it('não sobrepõe compromissos e usa a janela livre antes de um compromisso', () => {
    const result = planDay(
      [task({ id: 'a', title: 'Estudo', estimateMinutes: 60 })],
      [{ start: at(10), end: at(11) }],
    )
    expect(result.blocks[0]).toMatchObject({ start: at(9), end: at(10) })
  })

  it('tarefa que não cabe na janela vai para "não encaixadas"', () => {
    const result = planDay([task({ id: 'a', title: 'Longa', estimateMinutes: 120 })], [], {
      dayStart: at(9),
      dayEnd: at(10),
    })
    expect(result.blocks).toEqual([])
    expect(result.unscheduled.map((item) => item.id)).toEqual(['a'])
  })

  it('respeita o limite de carga diária', () => {
    const result = planDay(
      [
        task({ id: 'a', title: 'Primeira', estimateMinutes: 60, dueDate: '2026-12-17' }),
        task({ id: 'b', title: 'Segunda', estimateMinutes: 60, dueDate: '2026-12-18' }),
      ],
      [],
      { maxDailyMinutes: 60 },
    )
    expect(result.blocks.map((block) => block.taskId)).toEqual(['a'])
    expect(result.unscheduled.map((item) => item.id)).toEqual(['b'])
  })

  it('ignora concluídas, sem estimativa, lixeira e tarefas bloqueadas por outra aberta', () => {
    const blocker = task({ id: 'pre', title: 'Pré-requisito', estimateMinutes: null })
    const result = planDay(
      [
        task({ id: 'done', title: 'Feita', status: 'done', estimateMinutes: 30 }),
        task({ id: 'sem', title: 'Sem estimativa', estimateMinutes: null }),
        task({ id: 'lixo', title: 'Lixeira', state: 'deleted', estimateMinutes: 30 }),
        task({ id: 'bloq', title: 'Bloqueada', estimateMinutes: 30, blockedBy: ['pre'] }),
        blocker,
        task({ id: 'ok', title: 'Válida', estimateMinutes: 30 }),
      ],
      [],
    )
    expect(result.blocks.map((block) => block.taskId)).toEqual(['ok'])
    expect(result.blocks.map((block) => block.taskId)).not.toContain('bloq')
    expect(result.blocks.map((block) => block.taskId)).not.toContain('done')
    expect(result.blocks.map((block) => block.taskId)).not.toContain('lixo')
  })

  it('tarefa com prazo mais próximo vem antes, mesmo com prioridade menor', () => {
    const result = planDay(
      [
        task({ id: 'depois', title: 'Depois', priority: 'high', dueDate: '2026-12-30' }),
        task({ id: 'antes', title: 'Antes', priority: 'low', dueDate: '2026-12-17' }),
      ],
      [],
    )
    expect(result.blocks.map((block) => block.taskId)).toEqual(['antes', 'depois'])
  })
})

describe('compromissos que ocupam um dia', () => {
  const lisbon = 'Europe/Lisbon'

  it('converte compromisso com horário para minutos do dia no fuso do usuário', () => {
    const busy = busyMinutesOn(
      [
        {
          allDay: false,
          start: new Date('2026-07-01T08:00:00.000Z'),
          end: new Date('2026-07-01T09:30:00.000Z'),
        },
      ],
      '2026-07-01',
      lisbon,
    )
    expect(busy).toEqual([{ start: at(9), end: at(10, 30) }])
    expect(busyMinutesOn([], '2026-07-01', lisbon)).toEqual([])
  })

  it('dia inteiro não bloqueia a agenda, e evento que atravessa a meia-noite ocupa só a parte do dia', () => {
    expect(
      busyMinutesOn(
        [{ allDay: true, start: new Date('2026-07-01T00:00:00.000Z'), end: null }],
        '2026-07-01',
        lisbon,
      ),
    ).toEqual([])
    const overnight = busyMinutesOn(
      [
        {
          allDay: false,
          start: new Date('2026-07-01T22:00:00.000Z'),
          end: new Date('2026-07-02T01:00:00.000Z'),
        },
      ],
      '2026-07-02',
      lisbon,
    )
    expect(overnight).toEqual([{ start: 0, end: at(2) }])
  })
})
