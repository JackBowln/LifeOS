import { z } from 'zod'

/** Escolha de feriados da pessoa (ADR-140). Os nacionais são calculados no aparelho. */
export const HOLIDAY_COUNTRIES = ['PT', 'BR'] as const
export type HolidayCountry = (typeof HOLIDAY_COUNTRIES)[number]

export const LOCAL_HOLIDAYS_MAX = 5
export const HOLIDAY_NAME_MAX = 60

/** 2024 é bissexto: 29/02 é aceito e só aparece em ano bissexto. */
function isMonthDay(day: string): boolean {
  const date = new Date(`2024-${day}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(5, 10) === day
}

/** Feriado municipal digitado: repete todo ano no mesmo dia (MM-DD). */
export const LocalHolidaySchema = z.object({
  day: z
    .string()
    .regex(/^\d{2}-\d{2}$/, 'Escolha o dia e o mês')
    .refine(isMonthDay, 'Essa data não existe'),
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome do feriado')
    .max(HOLIDAY_NAME_MAX, `Use até ${HOLIDAY_NAME_MAX} caracteres no nome`),
})
export type LocalHoliday = z.infer<typeof LocalHolidaySchema>

export interface HolidayPreferences {
  countries: HolidayCountry[]
  local: LocalHoliday[]
}

export function sameLocalHoliday(a: LocalHoliday, b: LocalHoliday): boolean {
  return a.day === b.day && a.name.toLocaleLowerCase('pt-BR') === b.name.toLocaleLowerCase('pt-BR')
}

/**
 * Sem escolha salva, vale só Portugal. Lista vazia continua vazia: a pessoa desligou tudo.
 * Entradas inválidas, repetidas ou acima do limite são descartadas. Nunca lança erro.
 */
export function normalizeHolidays(raw: unknown): HolidayPreferences {
  const { countries, local } = (raw ?? {}) as { countries?: unknown; local?: unknown }
  const kept: LocalHoliday[] = []
  for (const entry of Array.isArray(local) ? local : []) {
    const parsed = LocalHolidaySchema.safeParse(entry)
    if (!parsed.success || kept.some((item) => sameLocalHoliday(item, parsed.data))) continue
    kept.push(parsed.data)
    if (kept.length === LOCAL_HOLIDAYS_MAX) break
  }
  return {
    countries: Array.isArray(countries)
      ? HOLIDAY_COUNTRIES.filter((country) => countries.includes(country))
      : ['PT'],
    local: kept,
  }
}
