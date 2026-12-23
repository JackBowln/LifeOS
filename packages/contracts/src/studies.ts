import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { searchKeyOf } from './work'

/**
 * Estudos (ADR-119): cursos e etapas em users/{uid}, privados. O progresso é calculado das etapas,
 * nunca digitado. O app não informa requisitos oficiais: as metas de aulas são de quem estuda.
 */

export const STUDY_COURSE_KINDS = ['curso', 'faculdade', 'conducao'] as const
export type StudyCourseKind = (typeof STUDY_COURSE_KINDS)[number]

export const STUDY_ENTRY_KINDS = [
  'aula',
  'prazo',
  'avaliacao',
  'teorica',
  'pratica',
  'exame-teorico',
  'exame-pratico',
] as const
export type StudyEntryKind = (typeof STUDY_ENTRY_KINDS)[number]

/** Tipos de etapa aceitos em cada curso. A carta de condução tem os próprios. */
export const ENTRY_KINDS_OF: Record<StudyCourseKind, readonly StudyEntryKind[]> = {
  curso: ['aula', 'prazo', 'avaliacao'],
  faculdade: ['aula', 'prazo', 'avaliacao'],
  conducao: ['teorica', 'pratica', 'exame-teorico', 'exame-pratico', 'prazo'],
}

/** Só estes tipos podem ser reprovados. */
export const GRADED_ENTRY_KINDS: readonly StudyEntryKind[] = [
  'avaliacao',
  'exame-teorico',
  'exame-pratico',
]

export const STUDY_ENTRY_STATUSES = ['pendente', 'concluida', 'reprovada'] as const
export type StudyEntryStatus = (typeof STUDY_ENTRY_STATUSES)[number]

export const STUDY_TITLE_MAX = 120
export const STUDY_NOTES_MAX = 2000
export const STUDY_RESULT_MAX = 60
export const STUDY_LESSON_GOAL_MAX = 500
export const STUDY_LESSONS_MAX = 100

const text = (max: number) => z.string().trim().max(max, `Use até ${max} caracteres`)
const LessonGoalSchema = z
  .number()
  .int('Use um número inteiro de aulas')
  .min(1, 'Use pelo menos 1 aula')
  .max(STUDY_LESSON_GOAL_MAX, `Use até ${STUDY_LESSON_GOAL_MAX} aulas`)
  .nullable()

export const StudyCourseDraftSchema = z
  .object({
    kind: z.enum(STUDY_COURSE_KINDS),
    title: text(STUDY_TITLE_MAX).min(1, 'Informe o nome'),
    institution: text(STUDY_TITLE_MAX).default(''),
    dueDate: CivilDateSchema.nullable().default(null),
    /** Metas de aulas da carta de condução, informadas pela pessoa. */
    theoryGoal: LessonGoalSchema.default(null),
    practiceGoal: LessonGoalSchema.default(null),
    notes: text(STUDY_NOTES_MAX).default(''),
  })
  .refine(
    (draft) =>
      draft.kind === 'conducao' || (draft.theoryGoal === null && draft.practiceGoal === null),
    { path: ['theoryGoal'], message: 'Meta de aulas só vale para a carta de condução' },
  )
export type StudyCourseDraft = z.output<typeof StudyCourseDraftSchema>

export const StudyCourseSchema = PersonalRecordBaseSchema.extend({
  kind: z.enum(STUDY_COURSE_KINDS),
  title: z.string().min(1).max(STUDY_TITLE_MAX),
  institution: z.string().max(STUDY_TITLE_MAX),
  dueDate: CivilDateSchema.nullable(),
  theoryGoal: z.number().int().min(1).max(STUDY_LESSON_GOAL_MAX).nullable(),
  practiceGoal: z.number().int().min(1).max(STUDY_LESSON_GOAL_MAX).nullable(),
  notes: z.string().max(STUDY_NOTES_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type StudyCourse = z.infer<typeof StudyCourseSchema>

export const StudyEntryDraftSchema = z
  .object({
    courseId: z.string().min(1),
    kind: z.enum(STUDY_ENTRY_KINDS),
    title: text(STUDY_TITLE_MAX).default(''),
    date: CivilDateSchema.nullable().default(null),
    status: z.enum(STUDY_ENTRY_STATUSES).default('pendente'),
    /** Quantas aulas o registro representa, para lançar de uma vez as que já foram feitas. */
    lessons: z
      .number()
      .int('Use um número inteiro de aulas')
      .min(1, 'Use pelo menos 1 aula')
      .max(STUDY_LESSONS_MAX, `Use até ${STUDY_LESSONS_MAX} aulas por registro`)
      .default(1),
    /** Nota ou resultado, como foi divulgado. */
    result: text(STUDY_RESULT_MAX).default(''),
  })
  .superRefine((draft, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })
    if (['aula', 'prazo', 'avaliacao'].includes(draft.kind) && !draft.title)
      issue('title', 'Informe o que é')
    if (draft.kind === 'prazo' && !draft.date) issue('date', 'Informe a data do prazo')
    if (draft.status === 'reprovada' && !GRADED_ENTRY_KINDS.includes(draft.kind))
      issue('status', 'Só avaliações e exames podem ser reprovados')
    if (draft.lessons !== 1 && draft.kind !== 'teorica' && draft.kind !== 'pratica')
      issue('lessons', 'Quantidade só vale para aulas de condução')
  })
export type StudyEntryDraft = z.output<typeof StudyEntryDraftSchema>

export const StudyEntrySchema = PersonalRecordBaseSchema.extend({
  courseId: z.string().min(1),
  kind: z.enum(STUDY_ENTRY_KINDS),
  title: z.string().max(STUDY_TITLE_MAX),
  date: CivilDateSchema.nullable(),
  status: z.enum(STUDY_ENTRY_STATUSES),
  lessons: z.number().int().min(1).max(STUDY_LESSONS_MAX),
  result: z.string().max(STUDY_RESULT_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type StudyEntry = z.infer<typeof StudyEntrySchema>

export function studyCourseSearchKey(
  draft: Pick<StudyCourseDraft, 'title' | 'institution' | 'notes'>,
): string {
  return searchKeyOf(draft.title, draft.institution, draft.notes)
}

export function studyEntrySearchKey(draft: Pick<StudyEntryDraft, 'title' | 'result'>): string {
  return searchKeyOf(draft.title, draft.result)
}
