import { describe, expect, it } from 'vitest'
import {
  InboxCaptureSchema,
  ProjectDraftSchema,
  TaskDraftSchema,
  ProjectTemplateDraftSchema,
  TaskVersionSchema,
  searchKeyOf,
  DESCRIPTION_MAX,
  SEARCH_KEY_MAX,
  TITLE_MAX,
} from './work'

describe('rascunho de tarefa', () => {
  it('aplica padrões seguros: a fazer, sem prioridade e sem prazo', () => {
    const parsed = TaskDraftSchema.parse({ title: '  Renovar passaporte  ' })
    expect(parsed).toEqual({
      title: 'Renovar passaporte',
      description: '',
      status: 'todo',
      priority: 'none',
      projectId: null,
      dueDate: null,
      estimateMinutes: null,
      recurrence: null,
    })
  })

  it('aceita repetição com prazo e recusa repetição sem prazo', () => {
    const repeating = {
      title: 'Pagar aluguel',
      dueDate: '2026-12-05',
      recurrence: { unit: 'month', interval: 1 },
    }
    expect(TaskDraftSchema.safeParse(repeating).success).toBe(true)
    const noDue = TaskDraftSchema.safeParse({
      title: 'Pagar aluguel',
      recurrence: { unit: 'month', interval: 1 },
    })
    expect(noDue.success).toBe(false)
    expect(noDue.success === false && noDue.error.issues[0]?.path).toEqual(['recurrence'])
  })

  it('recusa unidade desconhecida e intervalo fora de 1 a 365', () => {
    const due = '2026-12-05'
    expect(
      TaskDraftSchema.safeParse({
        title: 'x',
        dueDate: due,
        recurrence: { unit: 'year', interval: 1 },
      }).success,
    ).toBe(false)
    expect(
      TaskDraftSchema.safeParse({
        title: 'x',
        dueDate: due,
        recurrence: { unit: 'day', interval: 0 },
      }).success,
    ).toBe(false)
    expect(
      TaskDraftSchema.safeParse({
        title: 'x',
        dueDate: due,
        recurrence: { unit: 'day', interval: 366 },
      }).success,
    ).toBe(false)
  })

  it('rejeita título vazio e datas inexistentes', () => {
    expect(TaskDraftSchema.safeParse({ title: '   ' }).success).toBe(false)
    expect(TaskDraftSchema.safeParse({ title: 'x', dueDate: '2026-02-31' }).success).toBe(false)
  })

  it('rejeita estados fora do Kanban padrão', () => {
    expect(TaskDraftSchema.safeParse({ title: 'x', status: 'inbox' }).success).toBe(false)
  })
})

describe('projeto', () => {
  it('exige título e aceita prazo opcional', () => {
    expect(ProjectDraftSchema.safeParse({ title: 'Carta de condução' }).success).toBe(true)
    expect(ProjectDraftSchema.safeParse({ title: '' }).success).toBe(false)
  })
})

describe('captura na caixa de entrada', () => {
  it('aceita texto com link http(s)', () => {
    const parsed = InboxCaptureSchema.parse({
      text: 'Vaga interessante',
      url: 'https://exemplo.com/vaga',
    })
    expect(parsed.url).toBe('https://exemplo.com/vaga')
    expect(parsed.kind).toBe('note')
  })

  it('rejeita links que não sejam http ou https', () => {
    expect(InboxCaptureSchema.safeParse({ text: 'x', url: 'javascript:alert(1)' }).success).toBe(
      false,
    )
    expect(InboxCaptureSchema.safeParse({ text: 'x', url: 'ftp://arquivo' }).success).toBe(false)
  })

  it('rejeita captura vazia', () => {
    expect(InboxCaptureSchema.safeParse({ text: '   ' }).success).toBe(false)
  })
})

describe('chave de busca normalizada', () => {
  it('remove acentos, põe em minúsculas e junta as partes', () => {
    expect(searchKeyOf('Renovação do  Passaporte', 'Ir à Conservatória')).toBe(
      'renovacao do passaporte ir a conservatoria',
    )
  })

  it('ignora partes vazias ou ausentes', () => {
    expect(searchKeyOf(null, '', 'Violão')).toBe('violao')
  })

  it('respeita o limite das regras com título e descrição no máximo', () => {
    const key = searchKeyOf('t'.repeat(TITLE_MAX), 'd'.repeat(DESCRIPTION_MAX))
    expect(key).toHaveLength(SEARCH_KEY_MAX)
    expect(key.startsWith('t'.repeat(TITLE_MAX))).toBe(true)
  })
})

describe('versão anterior de tarefa', () => {
  const base = {
    version: 0,
    title: 'Comprar pão',
    description: '',
    status: 'todo',
    priority: 'none',
    projectId: null,
    dueDate: null,
    estimateMinutes: null,
    state: 'active',
    deletedAt: null,
    updatedBy: 'alice',
    updatedAt: '2026-12-01T10:00:00.000Z',
  }

  it('aceita uma versão válida e recusa número de versão negativo', () => {
    expect(TaskVersionSchema.safeParse(base).success).toBe(true)
    expect(TaskVersionSchema.safeParse({ ...base, version: -1 }).success).toBe(false)
  })
})

describe('modelo de projeto do usuário', () => {
  it('exige nome e ao menos uma tarefa; limite de 50 tarefas', () => {
    expect(
      ProjectTemplateDraftSchema.safeParse({ name: 'Festa', tasks: ['Convites'] }).success,
    ).toBe(true)
    expect(ProjectTemplateDraftSchema.safeParse({ name: 'Festa', tasks: [] }).success).toBe(false)
    expect(ProjectTemplateDraftSchema.safeParse({ name: '  ', tasks: ['x'] }).success).toBe(false)
    const many = Array.from({ length: 51 }, (_, i) => `Tarefa ${i}`)
    expect(ProjectTemplateDraftSchema.safeParse({ name: 'Festa', tasks: many }).success).toBe(false)
  })
})
