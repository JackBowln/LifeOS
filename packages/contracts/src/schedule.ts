import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { RecordBaseSchema } from './records'

/** Folgas e dias de trabalho (ADR-122). Ficam no espaço; cada pessoa só grava os próprios. */

export const SCHEDULE_KINDS = ['folga', 'trabalho'] as const
export const ScheduleKindSchema = z.enum(SCHEDULE_KINDS)
export type ScheduleKind = z.infer<typeof ScheduleKindSchema>

export const SCHEDULE_NAME_MAX = 60
export const SCHEDULE_NOTE_MAX = 200

const scheduleFields = {
  kind: ScheduleKindSchema,
  startDate: CivilDateSchema,
  endDate: CivilDateSchema,
  /** Nome escolhido por quem registra: o app não mostra a outros membros os dados da conta. */
  personName: z
    .string()
    .trim()
    .min(1, 'Informe o seu nome')
    .max(SCHEDULE_NAME_MAX, `Use até ${SCHEDULE_NAME_MAX} caracteres no nome`),
  note: z.string().trim().max(SCHEDULE_NOTE_MAX, `Use até ${SCHEDULE_NOTE_MAX} caracteres na nota`),
}

const inOrder = (value: { startDate: string; endDate: string }) => value.endDate >= value.startDate
const orderMessage = { message: 'A data final não pode ser antes da inicial', path: ['endDate'] }

export const ScheduleDraftSchema = z.object(scheduleFields).refine(inOrder, orderMessage)
export type ScheduleDraft = z.infer<typeof ScheduleDraftSchema>

/** O dono do período é `createdBy`: as regras o prendem à conta que gravou. */
export const ScheduleEntrySchema = RecordBaseSchema.extend({
  ...scheduleFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
}).refine(inOrder, orderMessage)
export type ScheduleEntry = z.infer<typeof ScheduleEntrySchema>
