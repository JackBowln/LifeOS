import { describe, expect, it } from 'vitest'
import type { Application, Resume } from '@lifeos/contracts'
import {
  FOLLOW_UP_DAYS,
  followUpsDue,
  funnel,
  isFollowUpDue,
  nextResumeNumber,
  responseRate,
  sortedResumes,
} from './applications.logic'

const TODAY = '2026-12-17'

function app(overrides: Partial<Application> & Pick<Application, 'id'>): Application {
  return {
    ownerId: 'alice',
    state: 'active',
    createdBy: 'alice',
    updatedBy: 'alice',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    company: 'Acme',
    role: 'Dev',
    url: '',
    location: '',
    workModel: 'indefinido',
    salaryText: '',
    contact: '',
    stage: 'aplicada',
    appliedAt: '2026-12-01',
    lastContactAt: null,
    notes: '',
    searchKey: 'acme dev',
    deletedAt: null,
    ...overrides,
  }
}

describe('follow-up', () => {
  it('vence depois de FOLLOW_UP_DAYS sem contato desde o envio', () => {
    expect(FOLLOW_UP_DAYS).toBe(7)
    const sentSixDaysAgo = app({ id: 'a', appliedAt: '2026-12-11' })
    const sentSevenDaysAgo = app({ id: 'b', appliedAt: '2026-12-10' })
    expect(isFollowUpDue(sentSixDaysAgo, TODAY)).toBe(false)
    expect(isFollowUpDue(sentSevenDaysAgo, TODAY)).toBe(true)
  })

  it('o último contato reinicia a contagem', () => {
    const contacted = app({ id: 'a', appliedAt: '2026-12-01', lastContactAt: '2026-12-15' })
    expect(isFollowUpDue(contacted, TODAY)).toBe(false)
  })

  it('só vale para candidaturas aplicadas ou aguardando, ativas', () => {
    const old = '2026-11-01'
    expect(isFollowUpDue(app({ id: 'a', stage: 'entrevista', appliedAt: old }), TODAY)).toBe(false)
    expect(isFollowUpDue(app({ id: 'b', stage: 'salva', appliedAt: null }), TODAY)).toBe(false)
    expect(isFollowUpDue(app({ id: 'c', stage: 'aguardando', appliedAt: old }), TODAY)).toBe(true)
    expect(
      isFollowUpDue(app({ id: 'd', stage: 'aguardando', appliedAt: old, state: 'deleted' }), TODAY),
    ).toBe(false)
  })

  it('lista os devidos do mais antigo para o mais recente', () => {
    const list = [
      app({ id: 'novo', appliedAt: '2026-12-02' }),
      app({ id: 'antigo', appliedAt: '2026-11-20' }),
      app({ id: 'recente', appliedAt: '2026-12-05', stage: 'aguardando' }),
      app({ id: 'cedo-demais', appliedAt: '2026-12-16' }),
    ]
    expect(followUpsDue(list, TODAY).map((item) => item.id)).toEqual(['antigo', 'novo', 'recente'])
  })
})

describe('funil', () => {
  it('conta apenas candidaturas em aberto, na ordem das etapas', () => {
    const list = [
      app({ id: 'a', stage: 'aplicada' }),
      app({ id: 'b', stage: 'aplicada' }),
      app({ id: 'c', stage: 'entrevista' }),
      app({ id: 'd', stage: 'rejeitada' }),
      app({ id: 'e', stage: 'salva', appliedAt: null, state: 'archived' }),
    ]
    const counts = funnel(list).filter((item) => item.count > 0)
    expect(counts).toEqual([
      { stage: 'aplicada', count: 2 },
      { stage: 'entrevista', count: 1 },
    ])
  })
})

describe('taxa de retorno', () => {
  it('conta respostas entre os envios da janela', () => {
    const list = [
      app({ id: 'a', stage: 'entrevista', appliedAt: '2026-12-10' }),
      app({ id: 'b', stage: 'aplicada', appliedAt: '2026-12-10' }),
      app({ id: 'c', stage: 'rejeitada', appliedAt: '2026-12-01' }),
      app({ id: 'antiga', stage: 'entrevista', appliedAt: '2026-08-01' }),
    ]
    expect(responseRate(list, TODAY, 90)).toEqual({ sent: 3, responded: 2, rate: 67 })
  })

  it('não conta candidaturas sem envio, arquivadas nem enviadas depois de hoje', () => {
    const list = [
      app({ id: 'a', stage: 'salva', appliedAt: null }),
      app({ id: 'b', stage: 'entrevista', appliedAt: '2026-12-10', state: 'archived' }),
      app({ id: 'c', stage: 'aplicada', appliedAt: '2026-12-20' }),
    ]
    expect(responseRate(list, TODAY)).toEqual({ sent: 0, responded: 0, rate: null })
  })

  it('inclui hoje na janela', () => {
    const list = [app({ id: 'a', stage: 'proposta', appliedAt: TODAY })]
    expect(responseRate(list, TODAY, 1)).toEqual({ sent: 1, responded: 1, rate: 100 })
  })
})

describe('versões de currículo', () => {
  const resume = (id: string, title: string, number: number) =>
    ({ id, title, number, searchKey: title.toLowerCase() }) as Resume
  const list = [resume('a', 'Técnico', 1), resume('b', 'Dados', 1), resume('c', 'Técnico', 2)]

  it('continua a sequência do mesmo nome, sem olhar acento nem maiúscula', () => {
    expect(nextResumeNumber(list, 'TECNICO')).toBe(3)
    expect(nextResumeNumber(list, 'Dados')).toBe(2)
    expect(nextResumeNumber([], 'Novo')).toBe(1)
  })

  it('ordena por nome e pela versão mais nova', () => {
    expect(sortedResumes(list).map((item) => item.id)).toEqual(['b', 'c', 'a'])
  })
})
