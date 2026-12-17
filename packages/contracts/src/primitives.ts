import { z } from 'zod'

/** Versão atual dos schemas persistidos. Incrementar ao alterar formato, com migração. */
export const SCHEMA_VERSION = 1 as const

/** Data civil (sem horário e sem fuso), no formato YYYY-MM-DD. */
export const CivilDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number) as [number, number, number]
    const date = new Date(Date.UTC(y, m - 1, d))
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  }, 'Data inexistente')

/** Instante absoluto em UTC, no formato ISO 8601 (ex.: 2026-12-17T13:00:00.000Z). */
export const UtcInstantSchema = z.iso.datetime({ offset: false })

/** Fuso horário IANA válido (ex.: Europe/Lisbon). */
export const TimeZoneSchema = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}, 'Fuso horário IANA inválido')

/** Código de moeda ISO 4217 (três letras maiúsculas). */
export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Código de moeda ISO 4217 inválido')

/**
 * Valor monetário em unidades menores inteiras (centavos). Nunca use ponto flutuante para dinheiro.
 * Ex.: 12,50 EUR => { amountMinor: 1250, currency: 'EUR' }.
 */
export const MoneySchema = z.object({
  amountMinor: z.number().int().safe(),
  currency: CurrencyCodeSchema,
})
export type Money = z.infer<typeof MoneySchema>
