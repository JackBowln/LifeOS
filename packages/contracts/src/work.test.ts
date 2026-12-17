import { describe, expect, it } from 'vitest'
import { InboxCaptureSchema, ProjectDraftSchema, TaskDraftSchema, searchKeyOf } from './work'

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
    })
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
})
