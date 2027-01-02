import { describe, expect, it } from 'vitest'
import type { Application, Document, InboxItem, Item, Project, Task } from '@lifeos/contracts'
import type { FinanceBudgetUsage } from '@/core/finance/finance.logic'
import { ALERT_RULES, daysSince, evaluateRules, type AlertContext } from './alert-rules'

const NOW = new Date('2026-12-17T12:00:00.000Z')
const TODAY = '2026-12-17'
const DAYS_AGO = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString()

function base(id: string) {
  return {
    id,
    workspaceId: 'ws1',
    state: 'active' as const,
    createdBy: 'alice',
    updatedBy: 'alice',
    createdAt: DAYS_AGO(30),
    updatedAt: DAYS_AGO(0),
    version: 0,
    schemaVersion: 1,
    searchKey: id,
    deletedAt: null,
  }
}

function task(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    ...base(overrides.id),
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
    ...overrides,
  } as Task
}

function project(overrides: Partial<Project> & { id: string; title: string }): Project {
  return {
    ...base(overrides.id),
    description: '',
    status: 'active',
    priority: 'none',
    startDate: null,
    dueDate: null,
    ...overrides,
  } as Project
}

function inbox(overrides: Partial<InboxItem> & { id: string; text: string }): InboxItem {
  return {
    ...base(overrides.id),
    url: null,
    kind: 'note',
    processedTaskId: null,
    ...overrides,
  } as InboxItem
}

function context(overrides: Partial<AlertContext> = {}): AlertContext {
  return { now: NOW, today: TODAY, tasks: [], projects: [], inboxItems: [], ...overrides }
}

const rule = (id: string) => {
  const found = ALERT_RULES.find((item) => item.id === id)
  if (!found) throw new Error(`regra ${id} não existe`)
  return found
}

describe('regras de aviso', () => {
  it('tarefa atrasada: aberta com prazo anterior a hoje; concluída não aparece', () => {
    const items = rule('tarefa-atrasada').evaluate(
      context({
        tasks: [
          task({ id: 'a', title: 'Atrasada', dueDate: '2026-12-10' }),
          task({ id: 'b', title: 'Concluída', status: 'done', dueDate: '2026-12-10' }),
          task({ id: 'c', title: 'Hoje', dueDate: TODAY }),
        ],
      }),
    )
    expect(items.map((item) => item.key)).toEqual(['tarefa-atrasada:a'])
    expect(items[0]?.detail).toBe('Venceu em 2026-12-10')
  })

  it('prazo amanhã: somente o dia seguinte', () => {
    const items = rule('prazo-amanha').evaluate(
      context({
        tasks: [
          task({ id: 'a', title: 'Amanhã', dueDate: '2026-12-18' }),
          task({ id: 'b', title: 'Depois', dueDate: '2026-12-19' }),
        ],
      }),
    )
    expect(items.map((item) => item.title)).toEqual(['Amanhã'])
  })

  it('aguardando parado: só depois de 7 dias sem alteração', () => {
    const items = rule('aguardando-parado').evaluate(
      context({
        tasks: [
          task({ id: 'a', title: 'Parada', status: 'waiting', updatedAt: DAYS_AGO(8) }),
          task({ id: 'b', title: 'Recente', status: 'waiting', updatedAt: DAYS_AGO(2) }),
          task({ id: 'c', title: 'Outra coluna', status: 'doing', updatedAt: DAYS_AGO(30) }),
        ],
      }),
    )
    expect(items.map((item) => item.title)).toEqual(['Parada'])
    expect(items[0]?.detail).toBe('Sem alteração há 8 dias')
  })

  it('caixa parada: pendente há 7 dias ou mais; processado não conta', () => {
    const items = rule('caixa-parada').evaluate(
      context({
        inboxItems: [
          inbox({ id: 'a', text: 'Ideia antiga', createdAt: DAYS_AGO(9) }),
          inbox({ id: 'b', text: 'Recente', createdAt: DAYS_AGO(1) }),
          inbox({ id: 'c', text: 'Arquivada', state: 'archived', createdAt: DAYS_AGO(40) }),
        ],
      }),
    )
    expect(items.map((item) => item.title)).toEqual(['Ideia antiga'])
  })

  it('projeto inativo: em andamento e sem alteração recente em si nem nas tarefas', () => {
    const items = rule('projeto-inativo').evaluate(
      context({
        projects: [
          project({ id: 'p1', title: 'Parado', updatedAt: DAYS_AGO(20) }),
          project({ id: 'p2', title: 'Com tarefa recente', updatedAt: DAYS_AGO(20) }),
          project({ id: 'p3', title: 'Pausado', status: 'paused', updatedAt: DAYS_AGO(40) }),
        ],
        tasks: [task({ id: 't', title: 'Tocada', projectId: 'p2', updatedAt: DAYS_AGO(1) })],
      }),
    )
    expect(items.map((item) => item.title)).toEqual(['Parado'])
  })

  it('dias desde um instante são contados por dia inteiro, e data inválida conta como zero', () => {
    expect(daysSince(DAYS_AGO(3), NOW)).toBe(3)
    expect(daysSince('não é data', NOW)).toBe(0)
  })
})

describe('avaliação das regras', () => {
  it('regra desativada aparece no relatório, mas marcada como inativa', () => {
    const report = evaluateRules(
      context({ tasks: [task({ id: 'a', title: 'Atrasada', dueDate: '2026-12-10' })] }),
      ['tarefa-atrasada'],
    )
    const late = report.find((item) => item.id === 'tarefa-atrasada')
    expect(late?.enabled).toBe(false)
    expect(late?.items).toHaveLength(1)
    expect(report.filter((item) => item.enabled).length).toBe(ALERT_RULES.length - 1)
  })

  it('chaves das regras são únicas para o mesmo registro em regras diferentes', () => {
    const report = evaluateRules(
      context({
        tasks: [
          task({
            id: 'a',
            title: 'X',
            dueDate: '2026-12-10',
            status: 'waiting',
            updatedAt: DAYS_AGO(9),
          }),
        ],
      }),
      [],
    )
    const keys = report.flatMap((item) => item.items.map((entry) => entry.key))
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toEqual(['tarefa-atrasada:a', 'aguardando-parado:a'])
  })
})

describe('documentos com vencimento', () => {
  function documentFixture(overrides: Partial<Document>): Document {
    return {
      id: 'd1',
      ownerId: 'u1',
      state: 'active',
      createdBy: 'u1',
      updatedBy: 'u1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      version: 0,
      schemaVersion: 1,
      title: 'CNH',
      category: 'conducao',
      issueDate: null,
      expiryDate: '2027-01-05',
      reminderDays: 30,
      holder: '',
      notes: '',
      searchKey: 'cnh',
      deletedAt: null,
      ...overrides,
    }
  }

  it('avisa de vencido e de vencimento dentro do lembrete, e ignora o resto', () => {
    const documents = [
      documentFixture({ id: 'vencido', expiryDate: '2026-12-10' }),
      documentFixture({ id: 'breve', expiryDate: '2027-01-05' }),
      documentFixture({ id: 'longe', expiryDate: '2028-01-01' }),
      documentFixture({
        id: 'lixeira',
        expiryDate: '2026-12-10',
        state: 'deleted',
        deletedAt: NOW.toISOString(),
      }),
    ]
    const report = evaluateRules(context({ documents }), [])
    const rule = report.find((item) => item.id === 'documento-vencendo')
    expect(rule?.items.map((item) => item.key)).toEqual([
      'documento-vencendo:vencido',
      'documento-vencendo:breve',
    ])
    expect(rule?.items[0]?.detail).toBe('Venceu há 7 dias')
    expect(rule?.items[1]?.detail).toBe('Vence em 19 dias')
  })

  it('o aviso de documentos pode ser desativado como os demais', () => {
    const documents = [documentFixture({ expiryDate: '2026-12-10' })]
    const report = evaluateRules(context({ documents }), ['documento-vencendo'])
    expect(report.find((item) => item.id === 'documento-vencendo')?.enabled).toBe(false)
  })
})

describe('garantia de itens', () => {
  const item = (id: string, expiryDate: string, reminderDays: number | null = 30) =>
    ({
      id,
      title: id,
      state: 'active',
      collectionId: 'c1',
      warranty: { expiryDate, reminderDays, receipts: [] },
    }) as unknown as Item

  it('avisa só antes de vencer e dentro do prazo, e leva ao item', () => {
    const warrantyItems = [
      item('breve', '2027-01-05'),
      item('hoje', '2026-12-17', 0),
      item('vencida', '2026-12-16'),
      item('longe', '2028-01-01'),
      item('sem-aviso', '2026-12-18', null),
      { ...item('lixeira', '2026-12-18'), state: 'deleted' as const },
      { ...item('sem-garantia', '2026-12-18'), warranty: null },
    ]
    const rule = evaluateRules(context({ warrantyItems }), []).find(
      ({ id }) => id === 'garantia-vencendo',
    )
    expect(rule?.items).toEqual([
      {
        key: 'garantia-vencendo:breve',
        title: 'breve',
        detail: 'Vence em 19 dias',
        href: '/colecoes?colecao=c1&item=breve',
      },
      expect.objectContaining({ title: 'hoje', detail: 'Vence hoje' }),
    ])
  })
})

describe('candidaturas sem retorno', () => {
  function application(overrides: Partial<Application> & { id: string }): Application {
    return {
      ...base(overrides.id),
      ownerId: 'alice',
      company: 'Acme',
      role: 'Dev frontend',
      url: '',
      location: '',
      workModel: 'indefinido',
      salaryText: '',
      contact: '',
      stage: 'aplicada',
      appliedAt: '2026-12-01',
      lastContactAt: null,
      notes: '',
      ...overrides,
    } as unknown as Application
  }

  it('aparece depois de uma semana sem contato, com empresa, vaga e dias', () => {
    const items = rule('candidatura-sem-retorno').evaluate(
      context({ applications: [application({ id: 'a1' })] }),
    )
    expect(items).toEqual([
      {
        key: 'candidatura-sem-retorno:a1',
        title: 'Acme: Dev frontend',
        detail: 'Sem retorno há 16 dias',
        href: '/carreira',
      },
    ])
  })

  it('some com contato recente, etapa encerrada ou candidatura na lixeira', () => {
    const items = rule('candidatura-sem-retorno').evaluate(
      context({
        applications: [
          application({ id: 'contato', lastContactAt: '2026-12-15' }),
          application({ id: 'fechada', stage: 'rejeitada' }),
          application({ id: 'lixeira', state: 'deleted', deletedAt: DAYS_AGO(1) }),
        ],
      }),
    )
    expect(items).toEqual([])
  })

  it('a regra vem ligada por padrão e pode ser desativada como as demais', () => {
    const report = evaluateRules(context({ applications: [application({ id: 'a1' })] }), [
      'candidatura-sem-retorno',
    ])
    const entry = report.find((item) => item.id === 'candidatura-sem-retorno')
    expect(entry?.enabled).toBe(false)
    expect(entry?.items).toHaveLength(1)
  })
})

describe('orçamento no limite (LIFE-38)', () => {
  it('avisa perto e acima do limite, sem mostrar valores', () => {
    const usage = (id: string, state: 'ok' | 'near' | 'over', percent: number) =>
      ({ budget: { id, category: id }, spentCents: 123456, percent, state }) as FinanceBudgetUsage
    const items = rule('orcamento-limite').evaluate(
      context({
        budgets: [
          usage('Casa', 'ok', 10),
          usage('Lazer', 'near', 85),
          usage('Mercado', 'over', 120),
        ],
      }),
    )
    expect(items.map(({ title, detail }) => `${title}: ${detail}`)).toEqual([
      'Lazer: Perto do limite do mês (85%)',
      'Mercado: Passou do limite do mês (120%)',
    ])
  })
})

describe('despesas recorrentes (LIFE-70)', () => {
  it('avisa só as ativas, vencidas ou dentro do prazo, sem valores', () => {
    const today = '2027-01-10'
    const expense = (description: string, nextDue: string, status = 'active') =>
      ({
        id: description,
        description,
        nextDue,
        status,
        reminderDays: 3,
        amountCents: 98765,
      }) as never
    const items = rule('despesa-recorrente').evaluate(
      context({
        today,
        recurring: [
          expense('Luz', '2027-01-09'),
          expense('Água', '2027-01-10'),
          expense('Net', '2027-01-13'),
          expense('Gás', '2027-01-14'),
          expense('Revista', '2027-01-09', 'paused'),
          expense('Curso', '2027-01-09', 'ended'),
        ],
      }),
    )
    expect(items.map(({ title, detail }) => `${title}: ${detail}`)).toEqual([
      'Luz: Venceu há 1 dia',
      'Água: Vence hoje',
      'Net: Vence em 3 dias',
    ])
  })
})
