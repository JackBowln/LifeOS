import { describe, expect, it } from 'vitest'
import { StudyCourseDraftSchema, StudyEntryDraftSchema } from './studies'

const issues = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? []

describe('estudos', () => {
  it('meta de aulas só vale para a carta de condução', () => {
    expect(
      StudyCourseDraftSchema.safeParse({ kind: 'conducao', title: 'Carta B', theoryGoal: 20 })
        .success,
    ).toBe(true)
    expect(
      issues(StudyCourseDraftSchema.safeParse({ kind: 'curso', title: 'Vue', theoryGoal: 20 })),
    ).toContain('Meta de aulas só vale para a carta de condução')
    expect(issues(StudyCourseDraftSchema.safeParse({ kind: 'curso', title: ' ' }))).toContain(
      'Informe o nome',
    )
  })

  it('confere o que cada tipo de etapa exige', () => {
    const entry = (input: object) =>
      issues(StudyEntryDraftSchema.safeParse({ courseId: 'c', ...input }))
    expect(entry({ kind: 'teorica', lessons: 10, status: 'concluida' })).toEqual([])
    expect(entry({ kind: 'aula' })).toContain('Informe o que é')
    expect(entry({ kind: 'prazo', title: 'Matrícula' })).toContain('Informe a data do prazo')
    expect(entry({ kind: 'pratica', status: 'reprovada' })).toContain(
      'Só avaliações e exames podem ser reprovados',
    )
    expect(entry({ kind: 'exame-pratico', status: 'reprovada' })).toEqual([])
    expect(entry({ kind: 'aula', title: 'A', lessons: 2 })).toContain(
      'Quantidade só vale para aulas de condução',
    )
  })
})
