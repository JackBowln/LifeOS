import { describe, expect, it } from 'vitest'
import type { StudyCourse, StudyEntry } from '@lifeos/contracts'
import { courseProgress, daysText, drivingStatus, entriesOf, openDeadlines } from './studies.logic'

const entry = (overrides: Partial<StudyEntry>) =>
  ({
    id: 'e',
    courseId: 'c',
    state: 'active',
    kind: 'aula',
    title: 'Aula',
    date: null,
    status: 'pendente',
    lessons: 1,
    result: '',
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }) as StudyEntry

const course = (overrides: Partial<StudyCourse>) =>
  ({
    id: 'c',
    state: 'active',
    kind: 'curso',
    title: 'Vue',
    dueDate: null,
    theoryGoal: null,
    practiceGoal: null,
    ...overrides,
  }) as StudyCourse

describe('progresso', () => {
  it('conta concluídas e deixa reprovações de fora', () => {
    expect(courseProgress([])).toEqual({ done: 0, total: 0, percent: 0 })
    expect(
      courseProgress([
        entry({ status: 'concluida' }),
        entry({ status: 'reprovada', kind: 'avaliacao' }),
        entry({}),
        entry({}),
      ]),
    ).toEqual({ done: 1, total: 3, percent: 33 })
  })

  it('ignora a lixeira e outros cursos, e ordena por data com as sem data no fim', () => {
    const list = [
      entry({ id: 'sem' }),
      entry({ id: 'b', date: '2027-01-02' }),
      entry({ id: 'a', date: '2027-01-01' }),
      entry({ id: 'x', state: 'deleted' }),
      entry({ id: 'y', courseId: 'outro' }),
    ]
    expect(entriesOf(list, 'c').map((item) => item.id)).toEqual(['a', 'b', 'sem'])
  })
})

describe('carta de condução', () => {
  it('soma as aulas feitas em relação à meta', () => {
    const status = drivingStatus({ theoryGoal: 20, practiceGoal: null }, [
      entry({ kind: 'teorica', status: 'concluida', lessons: 10 }),
      entry({ kind: 'teorica', status: 'concluida' }),
      entry({ kind: 'teorica', status: 'pendente', lessons: 5 }),
      entry({ kind: 'pratica', status: 'concluida' }),
    ])
    expect(status.theory).toEqual({ done: 11, total: 20, percent: 55 })
    expect(status.practice).toEqual({ done: 1, total: 0, percent: 0 })
  })

  it('mostra a situação do exame, com reprovação e nova data', () => {
    const exam = (...entries: StudyEntry[]) =>
      drivingStatus({ theoryGoal: null, practiceGoal: null }, entries).theoryExam
    const failed = entry({ kind: 'exame-teorico', status: 'reprovada', date: '2027-01-10' })
    const next = entry({ kind: 'exame-teorico', date: '2027-02-10' })
    expect(exam()).toBe('Não marcado')
    expect(exam(failed)).toBe('Reprovado em 10/01/2027')
    expect(exam(failed, next)).toBe('Marcado para 10/02/2027 (1 reprovação)')
    expect(exam(failed, { ...next, status: 'concluida' })).toBe('Aprovado em 10/02/2027')
  })
})

describe('prazos', () => {
  it('reúne etapas pendentes e o prazo do curso, só de cursos ativos', () => {
    const list = openDeadlines(
      [course({ dueDate: '2027-01-05' }), course({ id: 'z', state: 'archived' })],
      [
        entry({ id: 'tarde', date: '2027-01-01', title: 'Trabalho' }),
        entry({ id: 'feito', date: '2027-01-02', status: 'concluida' }),
        entry({ id: 'arquivado', courseId: 'z', date: '2027-01-02' }),
      ],
      '2027-01-03',
    )
    expect(list.map((item) => [item.key, item.label, daysText(item.days)])).toEqual([
      ['tarde', 'Trabalho', 'atrasado há 2 dias'],
      ['c', 'Prazo final', 'em 2 dias'],
    ])
    expect(daysText(0)).toBe('hoje')
  })
})
