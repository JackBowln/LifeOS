import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERENCES,
  DEFAULT_TODAY_LAYOUT,
  normalizeTodayLayout,
  parsePreferencesSafely,
  UserPreferencesSchema,
} from './preferences'
import { SCHEMA_VERSION } from './primitives'

describe('disposição do Hoje nas preferências', () => {
  it('preferências sem todayLayout recebem o padrão (compatível com contas antigas)', () => {
    const parsed = UserPreferencesSchema.parse({ schemaVersion: SCHEMA_VERSION })
    expect(parsed.todayLayout).toEqual(DEFAULT_TODAY_LAYOUT)
    expect(DEFAULT_PREFERENCES.todayLayout).toEqual(DEFAULT_TODAY_LAYOUT)
  })

  it('valores inválidos voltam ao padrão', () => {
    expect(normalizeTodayLayout('lixo')).toEqual(DEFAULT_TODAY_LAYOUT)
    expect(normalizeTodayLayout(null)).toEqual(DEFAULT_TODAY_LAYOUT)
  })

  it('descarta ids desconhecidos e repetidos, e completa blocos faltantes no fim', () => {
    const layout = normalizeTodayLayout([
      { id: 'caixa', visible: false },
      { id: 'inexistente', visible: true },
      { id: 'caixa', visible: true },
      { id: 'atrasadas', visible: 'sim' },
      { id: 'hoje', visible: true },
    ])
    expect(layout).toEqual([
      { id: 'caixa', visible: false, width: 1 },
      { id: 'hoje', visible: true, width: 1 },
      { id: 'atrasadas', visible: true, width: 1 },
      { id: 'projetos', visible: true, width: 1 },
      { id: 'urgentes', visible: true, width: 2 },
      { id: 'preferencias', visible: true, width: 2 },
    ])
  })

  it('largura inválida ou ausente volta ao padrão do bloco', () => {
    const layout = normalizeTodayLayout([
      { id: 'hoje', visible: true, width: 2 },
      { id: 'caixa', visible: true, width: 9 },
      { id: 'urgentes', visible: true },
    ])
    expect(layout.find((item) => item.id === 'hoje')?.width).toBe(2)
    expect(layout.find((item) => item.id === 'caixa')?.width).toBe(1)
    expect(layout.find((item) => item.id === 'urgentes')?.width).toBe(2)
  })

  it('preserva a disposição válida ao passar pelo schema de novo', () => {
    const layout = normalizeTodayLayout([{ id: 'urgentes', visible: false, width: 1 }])
    const parsed = UserPreferencesSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      todayLayout: layout,
    })
    expect(parsed.todayLayout).toEqual(layout)
    expect(UserPreferencesSchema.parse({ ...parsed }).todayLayout).toEqual(layout)
  })

  it('leitura insegura de preferências com layout corrompido não lança erro', () => {
    const prefs = parsePreferencesSafely({
      schemaVersion: SCHEMA_VERSION,
      todayLayout: 'quebrado',
    })
    expect(prefs.todayLayout).toEqual(DEFAULT_TODAY_LAYOUT)
  })
})
