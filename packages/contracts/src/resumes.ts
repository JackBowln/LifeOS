import { z } from 'zod'
import { UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { HttpUrlSchema } from './applications'
import { searchKeyOf } from './work'

/**
 * Versões de currículo (ADR-118). Ficam em users/{uid}/resumes, privadas. Cada registro é uma
 * versão e não muda depois de salvo: assim a candidatura continua mostrando o que foi enviado.
 */

export const RESUME_TITLE_MAX = 80
export const RESUME_NOTES_MAX = 500

export const ResumeDraftSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Informe o nome do currículo')
    .max(RESUME_TITLE_MAX, `Use até ${RESUME_TITLE_MAX} caracteres`),
  url: HttpUrlSchema.default(''),
  /** O que mudou nesta versão. */
  notes: z
    .string()
    .trim()
    .max(RESUME_NOTES_MAX, `Use até ${RESUME_NOTES_MAX} caracteres`)
    .default(''),
})
export type ResumeDraft = z.output<typeof ResumeDraftSchema>

export const ResumeSchema = PersonalRecordBaseSchema.extend({
  title: z.string().min(1).max(RESUME_TITLE_MAX),
  number: z.number().int().min(1),
  url: z.string().max(500),
  notes: z.string().max(RESUME_NOTES_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Resume = z.infer<typeof ResumeSchema>

export function resumeSearchKey(draft: Pick<ResumeDraft, 'title'>): string {
  return searchKeyOf(draft.title)
}
