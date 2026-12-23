import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { searchKeyOf } from './work'

/**
 * Hábitos pessoais (Fase 5, ADR-045). Ficam em users/{uid}, como diário e documentos. Cada dia tem
 * no máximo um check-in por hábito, com id determinístico (hábito + data), então repetir a ação
 * no mesmo dia atualiza o registro em vez de duplicá-lo.
 */

export const HABIT_KINDS = ['binary', 'numeric', 'duration'] as const
export type HabitKind = (typeof HABIT_KINDS)[number]

export const CHECKIN_STATUSES = ['feito', 'pausa'] as const
export type CheckinStatus = (typeof CHECKIN_STATUSES)[number]

/** Momento do dia em que o hábito entra como rotina. Sem rotina = nulo. */
export const HABIT_ROUTINES = ['manha', 'noite'] as const
export type HabitRoutine = (typeof HABIT_ROUTINES)[number]

/** Horário de parede HH:MM, no fuso de preferência. Nulo = sem lembrete. */
const ReminderTimeSchema = z
  .string()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Informe um horário válido para o lembrete')
  .nullable()
  .default(null)

export const HABIT_NAME_MAX = 120
export const HABIT_UNIT_MAX = 20
export const HABIT_TARGET_MAX = 100_000

/** Dias da semana em que o hábito vale: 0 = domingo ... 6 = sábado. Dias fora da lista são folga. */
const WeekdaysSchema = z
  .array(z.number().int().min(0).max(6))
  .min(1, 'Escolha pelo menos um dia da semana')
  .max(7)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b))

export const HabitDraftSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Informe o nome do hábito')
      .max(HABIT_NAME_MAX, `Use até ${HABIT_NAME_MAX} caracteres`),
    kind: z.enum(HABIT_KINDS),
    unit: z.string().trim().max(HABIT_UNIT_MAX, `Use até ${HABIT_UNIT_MAX} caracteres`).default(''),
    target: z
      .number()
      .positive('Use uma meta maior que zero')
      .max(HABIT_TARGET_MAX, `Use uma meta até ${HABIT_TARGET_MAX}`)
      .default(1),
    weekdays: WeekdaysSchema,
    routine: z.enum(HABIT_ROUTINES).nullable().default(null),
    reminderTime: ReminderTimeSchema,
  })
  /** Hábito binário tem meta 1 por definição: feito ou não feito. */
  .transform((draft) => ({ ...draft, target: draft.kind === 'binary' ? 1 : draft.target }))
export type HabitDraft = z.output<typeof HabitDraftSchema>

export const HabitSchema = PersonalRecordBaseSchema.extend({
  name: z.string().min(1).max(HABIT_NAME_MAX),
  kind: z.enum(HABIT_KINDS),
  unit: z.string().max(HABIT_UNIT_MAX),
  target: z.number().positive().max(HABIT_TARGET_MAX),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  /** Ausentes nos hábitos criados antes das rotinas (ADR-120). */
  routine: z.enum(HABIT_ROUTINES).nullable().default(null),
  reminderTime: ReminderTimeSchema,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Habit = z.infer<typeof HabitSchema>

/** Identificador determinístico do check-in: um por hábito e dia. Regras do Firestore conferem. */
export function checkinIdOf(habitId: string, date: string): string {
  return `${habitId}_${date}`
}

export function habitSearchKey(draft: { name: string; unit: string }): string {
  return searchKeyOf(draft.name, draft.unit)
}

/** Entrada do check-in. Binário ignora o valor (vira 1 ao gravar); pausa é descanso planejado. */
export const CheckinDraftSchema = z.object({
  date: CivilDateSchema,
  status: z.enum(CHECKIN_STATUSES).default('feito'),
  value: z.number().min(0).max(HABIT_TARGET_MAX).default(0),
})
export type CheckinDraft = z.input<typeof CheckinDraftSchema>

export const HabitCheckinSchema = z
  .object({
    id: z.string().min(1),
    ownerId: z.string().min(1),
    habitId: z.string().min(1),
    date: CivilDateSchema,
    status: z.enum(CHECKIN_STATUSES),
    value: z.number().min(0).max(HABIT_TARGET_MAX),
    schemaVersion: z.literal(1),
    updatedAt: UtcInstantSchema,
    updatedBy: z.string().min(1),
  })
  .refine((checkin) => checkin.id === checkinIdOf(checkin.habitId, checkin.date), {
    message: 'Identificador do check-in não confere com hábito e data',
  })
  .refine((checkin) => checkin.status !== 'pausa' || checkin.value === 0, {
    message: 'Dia de pausa não tem valor',
  })
export type HabitCheckin = z.infer<typeof HabitCheckinSchema>
