import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERENCES,
  DEFAULT_TODAY_LAYOUT,
  normalizeBoardColumns,
  normalizeDisabledAlertRules,
  normalizeSavedTaskFilters,
  normalizeTodayLayout,
  parsePreferencesSafely,
  UserPreferencesSchema,
} from './preferences'
import { SCHEMA_VERSION } from './primitives'
import { SAVED_FILTERS_MAX } from './work'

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
      { id: 'urgentes', visible: true, width: 2 },
      { id: 'atrasadas', visible: true, width: 1 },
      { id: 'projetos', visible: true, width: 1 },
      { id: 'musica', visible: true, width: 2 },
      { id: 'habitos', visible: true, width: 2 },
      { id: 'despesas', visible: true, width: 2 },
      { id: 'folgas', visible: true, width: 2 },
      { id: 'preferencias', visible: true, width: 2 },
      { id: 'github', visible: false, width: 2 },
    ])
  })

  it('disposição antiga abre igual, e o cartão do GitHub entra escondido (LIFE-99 e LIFE-46)', () => {
    const before = (
      [
        'atrasadas',
        'hoje',
        'caixa',
        'projetos',
        'musica',
        'urgentes',
        'habitos',
        'despesas',
        'folgas',
        'preferencias',
      ] as const
    ).map((id) => ({ id, visible: id !== 'folgas', width: 1 as const }))
    expect(normalizeTodayLayout(before)).toEqual([
      ...before,
      { id: 'github', visible: false, width: 2 },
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

describe('filtros salvos nas preferências', () => {
  const valid = {
    id: 'f1',
    name: 'Contas',
    workspaceId: 'ws1',
    view: 'table',
    query: 'conta',
    priority: 'all',
    projectId: null,
  }

  it('sem filtros salvos, a lista começa vazia', () => {
    expect(UserPreferencesSchema.parse({ schemaVersion: SCHEMA_VERSION }).savedTaskFilters).toEqual(
      [],
    )
  })

  it('descarta entradas inválidas e repetidas, sem apagar as válidas', () => {
    const filters = normalizeSavedTaskFilters([
      valid,
      { ...valid, id: 'f2', view: 'inexistente' },
      { ...valid, id: 'f1', name: 'Repetido' },
      { ...valid, id: 'f3', name: '   ' },
      'lixo',
    ])
    expect(filters.map((item) => item.id)).toEqual(['f1'])
  })

  it('respeita o limite de filtros salvos', () => {
    const many = Array.from({ length: SAVED_FILTERS_MAX + 5 }, (_, i) => ({
      ...valid,
      id: `f${i}`,
    }))
    expect(normalizeSavedTaskFilters(many)).toHaveLength(SAVED_FILTERS_MAX)
  })
})

describe('regras de aviso desativadas', () => {
  it('sem chave, nenhuma regra está desativada; ids inválidos e repetidos são descartados', () => {
    expect(
      UserPreferencesSchema.parse({ schemaVersion: SCHEMA_VERSION }).disabledAlertRules,
    ).toEqual([])
    expect(
      normalizeDisabledAlertRules(['prazo-amanha', 'prazo-amanha', '', 42, 'caixa-parada']),
    ).toEqual(['prazo-amanha', 'caixa-parada'])
  })
})

describe('colunas do Kanban', () => {
  it('sem preferência salva, usa uma coluna por estado, na ordem padrão e visíveis', () => {
    const columns = normalizeBoardColumns(undefined)
    expect(columns.map((column) => column.status)).toEqual([
      'todo',
      'planned',
      'doing',
      'waiting',
      'done',
    ])
    expect(columns.every((column) => !column.hidden && column.wipLimit === null)).toBe(true)
    expect(DEFAULT_PREFERENCES.boardColumns).toEqual(columns)
  })

  it('descarta entradas inválidas e repetidas, e completa os estados que faltam no fim', () => {
    const columns = normalizeBoardColumns([
      { status: 'doing', name: 'Em curso', wipLimit: 2 },
      { status: 'doing', name: 'repetida' },
      { status: 'inexistente' },
      { status: 'todo', wipLimit: 0 },
    ])
    expect(columns.map((column) => column.status)).toEqual([
      'doing',
      'todo',
      'planned',
      'waiting',
      'done',
    ])
    expect(columns[0]).toMatchObject({ name: 'Em curso', wipLimit: 2 })
    expect(columns[1]).toMatchObject({ wipLimit: null, hidden: false })
  })

  it('nunca deixa o quadro sem coluna visível', () => {
    const columns = normalizeBoardColumns(
      ['todo', 'planned', 'doing', 'waiting', 'done'].map((status) => ({
        status,
        hidden: true,
      })),
    )
    expect(columns.some((column) => !column.hidden)).toBe(true)
  })

  it('nome em branco ou longo demais e cor fora da lista são descartados', () => {
    const columns = normalizeBoardColumns([{ status: 'todo', name: '   ', color: 'roxo' }])
    expect(columns[0]).toMatchObject({ status: 'todo', color: 'neutral' })
    expect(columns[0]?.name).toBeUndefined()
  })
})

describe('metas de prática (LIFE-37)', () => {
  const goalsOf = (practiceGoals?: unknown) =>
    UserPreferencesSchema.parse({ schemaVersion: SCHEMA_VERSION, practiceGoals }).practiceGoals

  it('sem preferência salva, não há meta', () => {
    expect(goalsOf()).toEqual({ leitura: null, violao: null })
  })

  it('meta inválida vira "sem meta", sem perder a outra', () => {
    expect(goalsOf({ leitura: 120, violao: 0 })).toEqual({ leitura: 120, violao: null })
    expect(goalsOf({ leitura: 10.5, violao: 90, piano: 3 })).toEqual({ leitura: null, violao: 90 })
    expect(goalsOf('quebrado')).toEqual({ leitura: null, violao: null })
  })
})
