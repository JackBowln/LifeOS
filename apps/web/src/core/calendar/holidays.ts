import type { HolidayCountry, HolidayPreferences } from '@lifeos/contracts'
import { addDaysTo } from '@/core/work/work.logic'

/**
 * Feriados nacionais de Portugal e do Brasil, calculados no aparelho (ADR-140).
 * Lei nova muda a lista: atualize aqui e nos testes de cada ano.
 */
export type HolidayType = 'feriado' | 'facultativo' | 'municipal'

export interface Holiday {
  name: string
  type: HolidayType
  /** Vazio nos municipais, que são digitados pela pessoa. */
  countries: HolidayCountry[]
}

export const COUNTRY_LABEL: Record<HolidayCountry, string> = { PT: 'Portugal', BR: 'Brasil' }

const TYPE_LABEL: Record<HolidayType, string> = {
  feriado: 'feriado',
  facultativo: 'ponto facultativo',
  municipal: 'feriado municipal',
}

/** Antes disto a lista de Portugal era outra. */
const FIRST_YEAR = 2016

/** Dia fixo (MM-DD) ou distância em dias até a Páscoa. */
interface Rule {
  on: string | number
  name: string
  type?: 'facultativo'
  since?: number
}

const RULES: Record<HolidayCountry, Rule[]> = {
  PT: [
    { on: '01-01', name: 'Ano-Novo' },
    { on: -47, name: 'Carnaval', type: 'facultativo' },
    { on: -2, name: 'Sexta-feira Santa' },
    { on: 0, name: 'Páscoa' },
    { on: '04-25', name: 'Dia da Liberdade' },
    { on: '05-01', name: 'Dia do Trabalhador' },
    { on: 60, name: 'Corpo de Deus' },
    { on: '06-10', name: 'Dia de Portugal' },
    { on: '08-15', name: 'Assunção de Nossa Senhora' },
    { on: '10-05', name: 'Implantação da República' },
    { on: '11-01', name: 'Todos os Santos' },
    { on: '12-01', name: 'Restauração da Independência' },
    { on: '12-08', name: 'Imaculada Conceição' },
    { on: '12-25', name: 'Natal' },
  ],
  BR: [
    { on: '01-01', name: 'Ano-Novo' },
    { on: -48, name: 'Carnaval', type: 'facultativo' },
    { on: -47, name: 'Carnaval', type: 'facultativo' },
    { on: -46, name: 'Quarta-feira de Cinzas', type: 'facultativo' },
    { on: -2, name: 'Sexta-feira Santa' },
    { on: '04-21', name: 'Tiradentes' },
    { on: '05-01', name: 'Dia do Trabalhador' },
    { on: 60, name: 'Corpus Christi', type: 'facultativo' },
    { on: '09-07', name: 'Independência do Brasil' },
    { on: '10-12', name: 'Nossa Senhora Aparecida' },
    { on: '11-02', name: 'Finados' },
    { on: '11-15', name: 'Proclamação da República' },
    { on: '11-20', name: 'Consciência Negra', since: 2024 },
    { on: '12-25', name: 'Natal' },
  ],
}

/** Domingo de Páscoa no calendário gregoriano (algoritmo de Meeus, Jones e Butcher). */
export function easterOf(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const g = Math.floor((8 * b + 13) / 25)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`
}

/** Feriados de uma data civil. O mesmo feriado nos dois países vira um item só. */
export function holidaysOn(date: string, preferences: HolidayPreferences): Holiday[] {
  const year = Number(date.slice(0, 4))
  const day = date.slice(5)
  const found: Holiday[] = []
  if (year >= FIRST_YEAR) {
    const easter = easterOf(year)
    for (const country of preferences.countries) {
      for (const { on, name, type = 'feriado', since = FIRST_YEAR } of RULES[country]) {
        if (year < since || (typeof on === 'string' ? on !== day : addDaysTo(easter, on) !== date))
          continue
        const same = found.find((item) => item.name === name && item.type === type)
        if (same) same.countries.push(country)
        else found.push({ name, type, countries: [country] })
      }
    }
  }
  for (const local of preferences.local)
    if (local.day === day) found.push({ name: local.name, type: 'municipal', countries: [] })
  return found
}

const IN_COUNTRY: Record<HolidayCountry, string> = { PT: 'em Portugal', BR: 'no Brasil' }

/** "Natal, feriado em Portugal e no Brasil" ou "Festa da vila, feriado municipal". */
export function holidayText({ name, type, countries }: Holiday): string {
  const where = countries.map((country) => IN_COUNTRY[country]).join(' e ')
  return `${name}, ${TYPE_LABEL[type]}${where && ` ${where}`}`
}
