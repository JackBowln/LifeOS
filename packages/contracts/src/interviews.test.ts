import { describe, expect, it } from 'vitest'
import { InterviewDraftSchema, InterviewSchema, interviewSearchKey } from './interviews'

const valid = {
  applicationId: 'app-1',
  scheduledAt: '2026-12-20T14:30:00.000Z',
}

describe('InterviewDraftSchema', () => {
  it('aceita o mínimo e aplica os padrões', () => {
    const draft = InterviewDraftSchema.parse(valid)
    expect(draft).toMatchObject({
      kind: 'rh',
      format: 'online',
      place: '',
      status: 'agendada',
      notes: '',
    })
  })

  it('exige candidatura e instante UTC', () => {
    expect(InterviewDraftSchema.safeParse({ ...valid, applicationId: '' }).success).toBe(false)
    expect(
      InterviewDraftSchema.safeParse({ ...valid, scheduledAt: '2026-12-20 14:30' }).success,
    ).toBe(false)
  })

  it('recusa tipo, formato e situação fora da lista', () => {
    expect(InterviewDraftSchema.safeParse({ ...valid, kind: 'bingo' }).success).toBe(false)
    expect(InterviewDraftSchema.safeParse({ ...valid, format: 'correio' }).success).toBe(false)
    expect(InterviewDraftSchema.safeParse({ ...valid, status: 'talvez' }).success).toBe(false)
  })

  it('limita o local em 300 caracteres e apara espaços', () => {
    expect(InterviewDraftSchema.parse({ ...valid, place: '  Sala 3  ' }).place).toBe('Sala 3')
    expect(InterviewDraftSchema.safeParse({ ...valid, place: 'x'.repeat(301) }).success).toBe(false)
  })
})

describe('InterviewSchema', () => {
  it('lê um registro completo', () => {
    const record = {
      id: 'i1',
      ownerId: 'alice',
      state: 'active',
      createdBy: 'alice',
      updatedBy: 'alice',
      createdAt: '2026-12-18T10:00:00.000Z',
      updatedAt: '2026-12-18T10:00:00.000Z',
      version: 0,
      schemaVersion: 1,
      applicationId: 'app-1',
      scheduledAt: '2026-12-20T14:30:00.000Z',
      kind: 'tecnica',
      format: 'online',
      place: 'meet',
      status: 'agendada',
      notes: '',
      searchKey: 'meet',
      deletedAt: null,
    }
    expect(InterviewSchema.safeParse(record).success).toBe(true)
  })

  it('chave de busca ignora acentos e caixa', () => {
    expect(interviewSearchKey({ place: 'Sala Ação', notes: 'RH' })).toBe(
      interviewSearchKey({ place: 'sala acao', notes: 'rh' }),
    )
  })
})
