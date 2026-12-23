import { z } from 'zod'
import { UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { TITLE_MAX } from './work'

/**
 * Sessões de foco e pausas (Fase 5, ADR-046). Ficam em users/{uid}/focusSessions, privadas.
 *
 * O tempo não depende de contar ticks: a sessão guarda o tempo já acumulado (`elapsedSeconds`) e,
 * se estiver correndo, o instante em que a última corrida começou (`runningSince`). O restante é
 * calculado a partir desses instantes, então recarregar a página ou suspender o aparelho não muda o
 * resultado.
 */

export const FOCUS_KINDS = ['focus', 'break'] as const
export type FocusKind = (typeof FOCUS_KINDS)[number]

export const FOCUS_STATUSES = ['running', 'paused', 'completed', 'cancelled'] as const
export type FocusStatus = (typeof FOCUS_STATUSES)[number]

export const FOCUS_MINUTES_MIN = 1
export const FOCUS_MINUTES_MAX = 240
export const FOCUS_SUBJECT_MAX = 120
export const ADJUSTMENTS_MAX = 20
export const ADJUSTMENT_REASON_MAX = 120
/** Ajuste manual de no máximo 24 h por lançamento. */
export const ADJUSTMENT_MAX_SECONDS = 24 * 60 * 60

const PlannedMinutesSchema = z
  .number()
  .int('Use minutos inteiros')
  .min(FOCUS_MINUTES_MIN, `Use pelo menos ${FOCUS_MINUTES_MIN} minuto`)
  .max(FOCUS_MINUTES_MAX, `Use até ${FOCUS_MINUTES_MAX} minutos`)

const LinkedRecordSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().min(1).max(TITLE_MAX),
})

/**
 * Tarefa e projeto da sessão (ADR-121), com os nomes daquele momento. Ligar a uma tarefa guarda
 * também o projeto dela, então o tempo não muda de projeto se a tarefa mudar depois.
 */
export const FocusLinkSchema = z
  .object({
    workspaceId: z.string().min(1).max(128),
    task: LinkedRecordSchema.nullable(),
    project: LinkedRecordSchema.nullable(),
  })
  .refine((link) => link.task !== null || link.project !== null, {
    message: 'Escolha uma tarefa ou um projeto',
  })
export type FocusLink = z.infer<typeof FocusLinkSchema>

export const FocusStartSchema = z.object({
  kind: z.enum(FOCUS_KINDS).default('focus'),
  plannedMinutes: PlannedMinutesSchema,
  subject: z
    .string()
    .trim()
    .max(FOCUS_SUBJECT_MAX, `Use até ${FOCUS_SUBJECT_MAX} caracteres`)
    .default(''),
  link: FocusLinkSchema.nullable().default(null),
})
export type FocusStart = z.output<typeof FocusStartSchema>

/** Ajuste manual auditado: quantidade com sinal e motivo obrigatório. */
export const FocusAdjustmentSchema = z.object({
  at: UtcInstantSchema,
  seconds: z
    .number()
    .int()
    .min(-ADJUSTMENT_MAX_SECONDS)
    .max(ADJUSTMENT_MAX_SECONDS)
    .refine((value) => value !== 0, 'Informe um ajuste diferente de zero'),
  reason: z.string().min(1, 'Informe o motivo do ajuste').max(ADJUSTMENT_REASON_MAX),
})
export type FocusAdjustment = z.infer<typeof FocusAdjustmentSchema>

export const FocusAdjustmentDraftSchema = z.object({
  minutes: z
    .number()
    .int('Use minutos inteiros')
    .min(-FOCUS_MINUTES_MAX, `Use entre -${FOCUS_MINUTES_MAX} e ${FOCUS_MINUTES_MAX} minutos`)
    .max(FOCUS_MINUTES_MAX, `Use entre -${FOCUS_MINUTES_MAX} e ${FOCUS_MINUTES_MAX} minutos`)
    .refine((value) => value !== 0, 'Informe um ajuste diferente de zero'),
  reason: z
    .string()
    .trim()
    .min(1, 'Informe o motivo do ajuste')
    .max(ADJUSTMENT_REASON_MAX, `Use até ${ADJUSTMENT_REASON_MAX} caracteres`),
})
export type FocusAdjustmentDraft = z.input<typeof FocusAdjustmentDraftSchema>

export const FocusSessionSchema = PersonalRecordBaseSchema.extend({
  kind: z.enum(FOCUS_KINDS),
  status: z.enum(FOCUS_STATUSES),
  subject: z.string().max(FOCUS_SUBJECT_MAX),
  /** Ausente nas sessões anteriores à ADR-121. */
  link: FocusLinkSchema.nullable().default(null),
  plannedMinutes: PlannedMinutesSchema,
  startedAt: UtcInstantSchema,
  runningSince: UtcInstantSchema.nullable(),
  elapsedSeconds: z
    .number()
    .int()
    .min(0)
    .max(FOCUS_MINUTES_MAX * 60),
  endedAt: UtcInstantSchema.nullable(),
  adjustments: z.array(FocusAdjustmentSchema).max(ADJUSTMENTS_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
  .refine((s) => (s.status === 'running') === (s.runningSince !== null), {
    message: 'Só sessão correndo tem instante de início da corrida',
  })
  .refine((s) => (s.status === 'completed' || s.status === 'cancelled') === (s.endedAt !== null), {
    message: 'Sessão encerrada precisa da data de término',
  })
export type FocusSession = z.infer<typeof FocusSessionSchema>
