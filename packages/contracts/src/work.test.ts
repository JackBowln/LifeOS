import { describe, expect, it } from 'vitest'
import {
  InboxCaptureSchema,
  ProjectDraftSchema,
  TaskCardSchema,
  TaskDraftSchema,
  TaskSchema,
  ProjectTemplateDraftSchema,
  TaskVersionSchema,
  newInboxItem,
  pageCaptureText,
  parseInboxCaptureHash,
  inboxCaptureHash,
  searchKeyOf,
  INBOX_TEXT_MAX,
  InboxItemSchema,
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

describe('capa, etiquetas e progresso do cartão (ADR-093)', () => {
  const cover = {
    id: 'a1',
    name: 'praia.jpg',
    contentType: 'image/jpeg',
    size: 10,
    path: 'workspaces/ws1/attachments/a1/praia.jpg',
    uploadedAt: '2026-12-01T10:00:00.000Z',
  }

  it('tarefa antiga, sem os campos novos, continua abrindo com os padrões', () => {
    const old = {
      id: 't1',
      workspaceId: 'ws1',
      state: 'active',
      createdBy: 'a',
      updatedBy: 'a',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      version: 3,
      schemaVersion: 1,
      title: 'Antiga',
      description: '',
      status: 'todo',
      priority: 'none',
      projectId: null,
      dueDate: null,
      estimateMinutes: null,
      completedAt: null,
      origin: 'manual',
      searchKey: 'antiga',
      deletedAt: null,
    }
    expect(TaskSchema.parse(old)).toMatchObject({
      cover: null,
      labels: [],
      checklist: [],
      progress: null,
    })
  })

  it('capa só aceita imagem', () => {
    expect(TaskCardSchema.safeParse({ cover }).success).toBe(true)
    expect(
      TaskCardSchema.safeParse({ cover: { ...cover, contentType: 'application/pdf' } }).success,
    ).toBe(false)
  })

  it('etiqueta exige nome e cor do tema, sem repetir nome e até 5', () => {
    const label = (name: string, color = 'teal') => ({ name, color })
    const ok = (labels: unknown[]) => TaskCardSchema.safeParse({ labels }).success
    expect(ok([label('Casa'), label('Banco', 'rose')])).toBe(true)
    expect(ok([label(' ')])).toBe(false)
    expect(ok([label('Casa', '#ff0000')])).toBe(false)
    expect(ok([label('Casa'), label('casa', 'sky')])).toBe(false)
    expect(ok(['a', 'b', 'c', 'd', 'e', 'f'].map((name) => label(name)))).toBe(false)
  })

  it('porcentagem é um inteiro de 0 a 100', () => {
    for (const progress of [0, 100, null])
      expect(TaskCardSchema.safeParse({ progress }).success).toBe(true)
    for (const progress of [-1, 101, 12.5])
      expect(TaskCardSchema.safeParse({ progress }).success).toBe(false)
  })
})

describe('captura de página (LIFE-47)', () => {
  it('põe o título na primeira linha e corta no limite sem partir um emoji', () => {
    expect(pageCaptureText(' Vaga ', ' Remoto ')).toBe('Vaga\n\nRemoto')
    expect(pageCaptureText('Vaga', '')).toBe('Vaga')
    const cut = pageCaptureText('a'.repeat(INBOX_TEXT_MAX - 1) + '😀', '')
    expect(cut).toBe('a'.repeat(INBOX_TEXT_MAX - 1))
  })

  it('leva a captura no endereço e recusa endereço adulterado', () => {
    const capture = {
      text: 'Preço: 50% & frete\n#1 “ótimo” 😀',
      url: 'https://exemplo.com/?a=1&b=%20#x',
      kind: 'link' as const,
    }
    expect(parseInboxCaptureHash(decodeURIComponent(inboxCaptureHash(capture)))).toEqual(capture)
    expect(parseInboxCaptureHash('#captura={"text":')).toBeNull()
    expect(parseInboxCaptureHash('#captura={"text":"x","url":"javascript:alert(1)"}')).toBeNull()
    expect(parseInboxCaptureHash('#outra')).toBeNull()
  })

  it('monta um item que o contrato aceita', () => {
    const item = newInboxItem(
      { text: 'Vaga', url: 'https://exemplo.com', kind: 'link' },
      { id: 'i1', workspaceId: 'ws1', uid: 'u1', now: '2026-12-28T10:00:00.000Z' },
    )
    expect(InboxItemSchema.parse(item)).toEqual(item)
    expect(item).toMatchObject({ createdBy: 'u1', version: 0, state: 'active' })
  })
})
