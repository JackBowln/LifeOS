import { z } from 'zod'
import { UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { searchKeyOf } from './work'

/**
 * Entrevistas de candidaturas (Fase 5, ADR-053). Ficam em users/{uid}/interviews, privadas, e sempre
 * ligadas a uma candidatura existente. O instante é UTC; a tela converte do fuso do aparelho.
 */

export const INTERVIEW_KINDS = ['rh', 'tecnica', 'gestor', 'final', 'outra'] as const
export type InterviewKind = (typeof INTERVIEW_KINDS)[number]

export const INTERVIEW_FORMATS = ['online', 'presencial', 'telefone'] as const
export type InterviewFormat = (typeof INTERVIEW_FORMATS)[number]

/** agendada: ainda não aconteceu ou não foi registrada; realizada e cancelada são desfechos. */
export const INTERVIEW_STATUSES = ['agendada', 'realizada', 'cancelada'] as const
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number]

export const INTERVIEW_PLACE_MAX = 300
export const INTERVIEW_NOTES_MAX = 2000
export const INTERVIEW_RESCHEDULES_MAX = 20

export const InterviewDraftSchema = z.object({
  applicationId: z.string().min(1, 'Escolha a candidatura'),
  scheduledAt: UtcInstantSchema,
  kind: z.enum(INTERVIEW_KINDS).default('rh'),
  format: z.enum(INTERVIEW_FORMATS).default('online'),
  /** Local ou link da reunião. Texto livre. */
  place: z
    .string()
    .trim()
    .max(INTERVIEW_PLACE_MAX, `Use até ${INTERVIEW_PLACE_MAX} caracteres`)
    .default(''),
  status: z.enum(INTERVIEW_STATUSES).default('agendada'),
  notes: z
    .string()
    .max(INTERVIEW_NOTES_MAX, `Use até ${INTERVIEW_NOTES_MAX} caracteres`)
    .default(''),
})
export type InterviewDraft = z.output<typeof InterviewDraftSchema>

export const InterviewSchema = PersonalRecordBaseSchema.extend({
  applicationId: z.string().min(1),
  scheduledAt: UtcInstantSchema,
  kind: z.enum(INTERVIEW_KINDS),
  format: z.enum(INTERVIEW_FORMATS),
  place: z.string().max(INTERVIEW_PLACE_MAX),
  status: z.enum(INTERVIEW_STATUSES),
  notes: z.string().max(INTERVIEW_NOTES_MAX),
  /** Horários anteriores, do primeiro ao último (ADR-117). Só existe em entrevista reagendada. */
  previousDates: z.array(UtcInstantSchema).max(INTERVIEW_RESCHEDULES_MAX).optional(),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Interview = z.infer<typeof InterviewSchema>

export function interviewSearchKey(draft: Pick<InterviewDraft, 'place' | 'notes'>): string {
  return searchKeyOf(draft.place, draft.notes)
}
