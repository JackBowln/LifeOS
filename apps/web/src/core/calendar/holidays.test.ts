import { describe, expect, it } from 'vitest'
import type { HolidayCountry, HolidayPreferences } from '@lifeos/contracts'
import { addDaysTo } from '@/core/work/work.logic'
import { easterOf, holidaysOn, holidayText, type HolidayType } from './holidays'

const only = (...countries: HolidayCountry[]): HolidayPreferences => ({ countries, local: [] })

function yearOf(year: number, preferences: HolidayPreferences, type: HolidayType): string[] {
  const days: string[] = []
  for (let date = `${year}-01-01`; date.startsWith(String(year)); date = addDaysTo(date, 1))
    if (holidaysOn(date, preferences).some((item) => item.type === type)) days.push(date.slice(5))
  return days
}

describe('feriados (LIFE-107)', () => {
  it('calcula a Páscoa', () => {
    expect([2016, 2019, 2024, 2025, 2026, 2027, 2038].map(easterOf)).toEqual([
      '2016-03-27',
      '2019-04-21',
      '2024-03-31',
      '2025-04-20',
      '2026-04-05',
      '2027-03-28',
      '2038-04-25',
    ])
  })

  it('lista os 13 feriados nacionais de Portugal e o Carnaval facultativo', () => {
    const fixed = ['08-15', '10-05', '11-01', '12-01', '12-08', '12-25']
    expect(yearOf(2026, only('PT'), 'feriado')).toEqual(
      ['01-01', '04-03', '04-05', '04-25', '05-01', '06-04', '06-10'].concat(fixed),
    )
    expect(yearOf(2027, only('PT'), 'feriado')).toEqual(
      ['01-01', '03-26', '03-28', '04-25', '05-01', '05-27', '06-10'].concat(fixed),
    )
    expect(yearOf(2026, only('PT'), 'facultativo')).toEqual(['02-17'])
    expect(yearOf(2027, only('PT'), 'facultativo')).toEqual(['02-09'])
  })

  it('lista os 10 feriados nacionais do Brasil e os facultativos à parte', () => {
    const fixed = ['04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']
    expect(yearOf(2026, only('BR'), 'feriado')).toEqual(['01-01', '04-03'].concat(fixed))
    expect(yearOf(2027, only('BR'), 'feriado')).toEqual(['01-01', '03-26'].concat(fixed))
    expect(yearOf(2026, only('BR'), 'facultativo')).toEqual(['02-16', '02-17', '02-18', '06-04'])
    expect(yearOf(2027, only('BR'), 'facultativo')).toEqual(['02-08', '02-09', '02-10', '05-27'])
  })

  it('Consciência Negra é nacional desde 2024, e nada nacional aparece antes de 2016', () => {
    expect(holidaysOn('2023-11-20', only('BR'))).toEqual([])
    expect(holidaysOn('2024-11-20', only('BR'))).toHaveLength(1)
    expect(holidaysOn('2015-12-25', only('PT', 'BR'))).toEqual([])
  })

  it('junta a data comum e separa quando o tipo difere', () => {
    expect(holidaysOn('2026-12-25', only('PT', 'BR')).map(holidayText)).toEqual([
      'Natal, feriado em Portugal e no Brasil',
    ])
    expect(holidaysOn('2026-02-17', only('PT', 'BR')).map(holidayText)).toEqual([
      'Carnaval, ponto facultativo em Portugal e no Brasil',
    ])
    expect(holidaysOn('2026-06-04', only('PT', 'BR')).map(holidayText)).toEqual([
      'Corpo de Deus, feriado em Portugal',
      'Corpus Christi, ponto facultativo no Brasil',
    ])
  })

  it('municipal repete todo ano, e 29/02 só em ano bissexto', () => {
    const local = [
      { day: '02-29', name: 'Dia raro' },
      { day: '07-07', name: 'Festa da vila' },
    ]
    const preferences = { countries: [], local }
    expect(holidaysOn('2015-07-07', preferences).map(holidayText)).toEqual([
      'Festa da vila, feriado municipal',
    ])
    expect(yearOf(2026, preferences, 'municipal')).toEqual(['07-07'])
    expect(yearOf(2028, preferences, 'municipal')).toEqual(['02-29', '07-07'])
  })

  it('sem países nem municipais, não há feriado', () => {
    expect(yearOf(2026, only(), 'feriado')).toEqual([])
  })
})
