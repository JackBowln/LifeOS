import { describe, expect, it } from 'vitest'
import { DEFAULT_CARD_PREFS, parseCardPrefs } from './kanban-card-prefs'

describe('aparência dos cartões do Kanban (ADR-078)', () => {
  it('sem nada salvo, usa o padrão', () => {
    expect(parseCardPrefs(null)).toEqual(DEFAULT_CARD_PREFS)
  })

  it('texto inválido ou de outro formato volta ao padrão', () => {
    expect(parseCardPrefs('{não é json')).toEqual(DEFAULT_CARD_PREFS)
    expect(parseCardPrefs('"texto"')).toEqual(DEFAULT_CARD_PREFS)
  })

  it('lê densidade e campos escolhidos, e ignora valores desconhecidos', () => {
    const prefs = parseCardPrefs(
      JSON.stringify({ density: 'compact', fields: { due: false, project: 'sim', extra: true } }),
    )
    expect(prefs.density).toBe('compact')
    expect(prefs.fields).toEqual({ priority: true, project: true, due: false, recurrence: true })
    expect(parseCardPrefs(JSON.stringify({ density: 'gigante' })).density).toBe('comfortable')
  })
})
