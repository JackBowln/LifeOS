import { describe, expect, it } from 'vitest'
import { normalizeHolidays, SCHEMA_VERSION, UserPreferencesSchema } from './index'

describe('escolha de feriados (LIFE-107)', () => {
  it('sem escolha ou com valor quebrado, vale só Portugal', () => {
    for (const raw of [undefined, null, 'x', 3, [], {}])
      expect(normalizeHolidays(raw)).toEqual({ countries: ['PT'], local: [] })
    expect(UserPreferencesSchema.parse({ schemaVersion: SCHEMA_VERSION }).holidays).toEqual({
      countries: ['PT'],
      local: [],
    })
  })

  it('lista vazia continua vazia, para quem desligou tudo', () => {
    expect(normalizeHolidays({ countries: [], local: [] })).toEqual({ countries: [], local: [] })
  })

  it('descarta país desconhecido ou repetido', () => {
    expect(normalizeHolidays({ countries: ['BR', 'ES', 'BR', 'PT'] }).countries).toEqual([
      'PT',
      'BR',
    ])
  })

  it('descarta data inexistente, nome vazio ou longo e item repetido; aceita 29/02', () => {
    const local = [
      { day: '02-29', name: ' Dia raro ' },
      { day: '02-29', name: 'DIA RARO' },
      { day: '02-30', name: 'Não existe' },
      { day: '13-01', name: 'Não existe' },
      { day: '6-1', name: 'Formato' },
      { day: '06-01', name: '  ' },
      { day: '06-01', name: 'x'.repeat(61) },
      null,
    ]
    expect(normalizeHolidays({ local }).local).toEqual([{ day: '02-29', name: 'Dia raro' }])
  })

  it('guarda no máximo 5 municipais', () => {
    const local = Array.from({ length: 8 }, (_, i) => ({ day: `0${i + 1}-10`, name: `F${i}` }))
    expect(normalizeHolidays({ local }).local).toHaveLength(5)
  })
})
