import { z } from 'zod'
import { TRANSACTION_AMOUNT_MAX_CENTS } from './finance'
import { CivilDateSchema, CurrencyCodeSchema, UtcInstantSchema } from './primitives'
import { RecordBaseSchema } from './records'

/**
 * Viagens (ADR-127): ficam no espaço ativo, então a família planeja junto num espaço compartilhado.
 * Custos em centavos inteiros, sempre na moeda da viagem. Nada é consultado fora do app.
 */

export const TRIP_TITLE_MAX = 120
export const TRIP_PLACE_MAX = 200
export const TRIP_NOTES_MAX = 2000

const text = (max: number) => z.string().trim().max(max, `Use até ${max} caracteres`)
const CentsSchema = z
  .number()
  .int('Use centavos inteiros')
  .min(1, 'Informe um valor maior que zero')
  .max(TRANSACTION_AMOUNT_MAX_CENTS, 'Valor acima do limite')
  .nullable()

const tripFields = {
  title: text(TRIP_TITLE_MAX).min(1, 'Informe o nome da viagem'),
  destination: text(TRIP_PLACE_MAX),
  startDate: CivilDateSchema,
  endDate: CivilDateSchema,
  currency: CurrencyCodeSchema,
  /** Nulo: sem orçamento definido. */
  budgetCents: CentsSchema,
  notes: text(TRIP_NOTES_MAX),
}
const inOrder = (trip: { startDate: string; endDate: string }) => trip.endDate >= trip.startDate
const orderMessage = { message: 'A volta não pode ser antes da ida', path: ['endDate'] }

export const TripDraftSchema = z.object(tripFields).refine(inOrder, orderMessage)
export type TripDraft = z.infer<typeof TripDraftSchema>

export const TripSchema = RecordBaseSchema.extend({
  ...tripFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
}).refine(inOrder, orderMessage)
export type Trip = z.infer<typeof TripSchema>

const itemFields = {
  tripId: z.string().min(1),
  title: text(TRIP_TITLE_MAX).min(1, 'Informe o que está planejado'),
  /** Nulo: ainda sem dia. */
  date: CivilDateSchema.nullable(),
  /** Hora local do destino, HH:MM, sem conversão de fuso. */
  time: z
    .string()
    .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Informe um horário válido')
    .nullable(),
  place: text(TRIP_PLACE_MAX),
  costCents: CentsSchema,
}
const timeNeedsDate = (item: { date: string | null; time: string | null }) =>
  item.time === null || item.date !== null
const timeMessage = { message: 'Para usar o horário, informe o dia', path: ['date'] }

export const TripItemDraftSchema = z.object(itemFields).refine(timeNeedsDate, timeMessage)
export type TripItemDraft = z.infer<typeof TripItemDraftSchema>

export const TripItemSchema = RecordBaseSchema.extend({
  ...itemFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
}).refine(timeNeedsDate, timeMessage)
export type TripItem = z.infer<typeof TripItemSchema>
