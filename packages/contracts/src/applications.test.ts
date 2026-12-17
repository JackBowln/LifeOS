import { describe, expect, it } from 'vitest'
import {
  ApplicationDraftSchema,
  ApplicationSchema,
  applicationSearchKey,
  type ApplicationDraft,
} from './index'

const base = { company: '  Acme  ', role: 'Dev frontend' }

function parseIssues(input: unknown): string[] {
  const result = ApplicationDraftSchema.safeParse(input)
  return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

describe('ApplicationDraftSchema', () => {
  it('aceita e normaliza os campos e usa etapa "salva" por padrão', () => {
    const draft: ApplicationDraft = ApplicationDraftSchema.parse(base)
    expect(draft.company).toBe('Acme')
    expect(draft.stage).toBe('salva')
    expect(draft.workModel).toBe('indefinido')
    expect(draft.appliedAt).toBeNull()
    expect(draft.salaryText).toBe('')
  })

  it('exige empresa e vaga', () => {
    expect(parseIssues({ company: ' ', role: 'Dev' })).toContain('Informe a empresa')
    expect(parseIssues({ company: 'Acme', role: '' })).toContain('Informe a vaga')
  })

  it('etapa enviada exige a data do envio', () => {
    expect(parseIssues({ ...base, stage: 'aplicada' })).toContain(
      'Informe a data do envio para esta etapa',
    )
    expect(parseIssues({ ...base, stage: 'aplicada', appliedAt: '2026-12-01' })).toEqual([])
  })

  it('etapas antes do envio não exigem data', () => {
    expect(parseIssues({ ...base, stage: 'preparando' })).toEqual([])
    expect(parseIssues({ ...base, stage: 'desistencia' })).toEqual([])
  })

  it('o contato não pode vir antes do envio, nem existir sem envio', () => {
    expect(
      parseIssues({
        ...base,
        stage: 'aguardando',
        appliedAt: '2026-12-10',
        lastContactAt: '2026-12-05',
      }),
    ).toContain('O contato deve ser depois do envio')
    expect(parseIssues({ ...base, stage: 'salva', lastContactAt: '2026-12-05' })).toContain(
      'Informe a data do envio antes do contato',
    )
  })

  it('aceita link http(s) e recusa outros esquemas', () => {
    expect(parseIssues({ ...base, url: 'https://jobs.example.com/vaga/1' })).toEqual([])
    expect(parseIssues({ ...base, url: 'javascript:alert(1)' })).toContain(
      'Use um endereço que comece com http:// ou https://',
    )
  })

  it('não aceita modelo de trabalho fora da lista', () => {
    expect(parseIssues({ ...base, workModel: 'marciano' })).not.toEqual([])
  })
})

describe('ApplicationSchema', () => {
  it('lê um registro completo', () => {
    const record = ApplicationSchema.parse({
      id: 'a1',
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
      workModel: 'remoto',
      salaryText: '',
      contact: '',
      stage: 'aplicada',
      appliedAt: '2026-12-01',
      lastContactAt: null,
      notes: '',
      searchKey: 'acme dev',
      deletedAt: null,
    })
    expect(record.stage).toBe('aplicada')
  })
})

describe('applicationSearchKey', () => {
  it('junta empresa, vaga, local e notas sem acento nem caixa', () => {
    expect(
      applicationSearchKey({ company: 'Ação', role: 'Dev', location: 'Porto', notes: '' }),
    ).toBe('acao dev porto')
  })
})
