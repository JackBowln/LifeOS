import {
  GRADED_ENTRY_KINDS,
  type StudyCourse,
  type StudyCourseKind,
  type StudyEntry,
  type StudyEntryKind,
  type StudyEntryStatus,
} from '@lifeos/contracts'
import { civilDaysBetween } from '@/core/organization/organization.logic'

/** Regras de estudos (ADR-119), sem efeitos colaterais. Datas são civis (AAAA-MM-DD). */

export const COURSE_KIND_LABEL: Record<StudyCourseKind, string> = {
  curso: 'Curso',
  faculdade: 'Faculdade',
  conducao: 'Carta de condução',
}

export const ENTRY_KIND_LABEL: Record<StudyEntryKind, string> = {
  aula: 'Aula',
  prazo: 'Prazo',
  avaliacao: 'Avaliação',
  teorica: 'Aula teórica',
  pratica: 'Aula prática',
  'exame-teorico': 'Exame teórico',
  'exame-pratico': 'Exame prático',
}

const isExam = (kind: StudyEntryKind) => kind === 'exame-teorico' || kind === 'exame-pratico'

export function isGraded(kind: StudyEntryKind): boolean {
  return GRADED_ENTRY_KINDS.includes(kind)
}

export function entryStatusLabel(kind: StudyEntryKind, status: StudyEntryStatus): string {
  if (status === 'pendente') return 'Pendente'
  if (status === 'reprovada') return isExam(kind) ? 'Reprovado' : 'Reprovada'
  if (kind === 'prazo') return 'Cumprido'
  return isExam(kind) ? 'Aprovado' : 'Concluída'
}

export function entryName(entry: Pick<StudyEntry, 'kind' | 'title'>): string {
  return entry.title || ENTRY_KIND_LABEL[entry.kind]
}

/** Data civil AAAA-MM-DD exibida como DD/MM/AAAA. */
export function dateText(date: string): string {
  return `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
}

/** Etapas do curso fora da lixeira: com data primeiro, da mais próxima para a mais distante. */
export function entriesOf(entries: readonly StudyEntry[], courseId: string): StudyEntry[] {
  return entries
    .filter((entry) => entry.courseId === courseId && entry.state === 'active')
    .sort(
      (a, b) =>
        (a.date ?? '9999').localeCompare(b.date ?? '9999') ||
        a.createdAt.localeCompare(b.createdAt),
    )
}

export interface StudyProgress {
  done: number
  total: number
  percent: number
}

function progress(done: number, total: number): StudyProgress {
  return {
    done,
    total,
    percent: total === 0 ? 0 : Math.min(100, Math.floor((done / total) * 100)),
  }
}

/** Etapas concluídas do total. Reprovação sai da conta: a nova tentativa é outra etapa. */
export function courseProgress(entries: readonly StudyEntry[]): StudyProgress {
  const counted = entries.filter((entry) => entry.status !== 'reprovada')
  return progress(counted.filter((entry) => entry.status === 'concluida').length, counted.length)
}

export interface DrivingStatus {
  /** `total` é a meta informada; zero quando não há meta. */
  theory: StudyProgress
  practice: StudyProgress
  theoryExam: string
  practiceExam: string
}

function examText(entries: readonly StudyEntry[], kind: StudyEntryKind): string {
  const of = (status: StudyEntryStatus) =>
    entries.filter((entry) => entry.kind === kind && entry.status === status)
  const on = (entry: StudyEntry) => (entry.date ? ` em ${dateText(entry.date)}` : '')
  const passed = of('concluida').at(-1)
  if (passed) return `Aprovado${on(passed)}`
  const failed = of('reprovada')
  const attempts =
    failed.length === 0
      ? ''
      : ` (${failed.length} ${failed.length === 1 ? 'reprovação' : 'reprovações'})`
  const next = of('pendente')[0]
  if (next) return `${next.date ? `Marcado para ${dateText(next.date)}` : 'Sem data'}${attempts}`
  const last = failed.at(-1)
  return last ? `Reprovado${on(last)}` : 'Não marcado'
}

/** Acompanhamento da carta: aulas feitas em relação à meta e situação dos exames. */
export function drivingStatus(
  course: Pick<StudyCourse, 'theoryGoal' | 'practiceGoal'>,
  entries: readonly StudyEntry[],
): DrivingStatus {
  const lessons = (kind: StudyEntryKind) =>
    entries
      .filter((entry) => entry.kind === kind && entry.status === 'concluida')
      .reduce((sum, entry) => sum + entry.lessons, 0)
  return {
    theory: progress(lessons('teorica'), course.theoryGoal ?? 0),
    practice: progress(lessons('pratica'), course.practiceGoal ?? 0),
    theoryExam: examText(entries, 'exame-teorico'),
    practiceExam: examText(entries, 'exame-pratico'),
  }
}

export function lessonsText(value: StudyProgress): string {
  if (value.total > 0) return `${value.done} de ${value.total} aulas`
  return value.done === 1 ? '1 aula' : `${value.done} aulas`
}

export interface StudyDeadline {
  key: string
  course: StudyCourse
  label: string
  date: string
  days: number
}

/** Prazos em aberto dos cursos ativos, do mais antigo ao mais distante: etapas e o prazo do curso. */
export function openDeadlines(
  courses: readonly StudyCourse[],
  entries: readonly StudyEntry[],
  today: string,
): StudyDeadline[] {
  return courses
    .filter((course) => course.state === 'active')
    .flatMap((course) => {
      const items = entriesOf(entries, course.id)
        .filter((entry) => entry.status === 'pendente')
        .map((entry) => ({ key: entry.id, label: entryName(entry), date: entry.date }))
      items.push({ key: course.id, label: 'Prazo final', date: course.dueDate })
      return items.flatMap(({ key, label, date }) =>
        date ? [{ key, course, label, date, days: civilDaysBetween(today, date) }] : [],
      )
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function daysText(days: number): string {
  if (days === 0) return 'hoje'
  const count = Math.abs(days)
  const unit = count === 1 ? 'dia' : 'dias'
  return days > 0 ? `em ${count} ${unit}` : `atrasado há ${count} ${unit}`
}
