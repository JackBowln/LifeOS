import { z } from 'zod'
import { CurrencyCodeSchema, SCHEMA_VERSION, TimeZoneSchema } from './primitives'
import { SAVED_FILTERS_MAX, SavedTaskFilterSchema, type SavedTaskFilter } from './work'

export const ThemePreferenceSchema = z.enum(['light', 'dark', 'system'])
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>

export const WeekStartSchema = z.enum(['sunday', 'monday'])
export type WeekStart = z.infer<typeof WeekStartSchema>

/**
 * Blocos da tela Hoje, na ordem padrão. A disposição (ocultar, ordem e largura) é
 * guardada nas preferências da conta (ADR-036).
 */
export const TODAY_WIDGET_IDS = [
  'atrasadas',
  'hoje',
  'caixa',
  'projetos',
  'urgentes',
  'preferencias',
] as const
export type TodayWidgetId = (typeof TODAY_WIDGET_IDS)[number]

/** Largura em colunas da grade do Hoje (4 no desktop, 2 no celular). */
export type TodayWidth = 1 | 2

export interface TodayLayoutItem {
  id: TodayWidgetId
  visible: boolean
  width: TodayWidth
}
export type TodayLayout = TodayLayoutItem[]

/** Indicadores começam estreitos; as listas começam largas. */
export const DEFAULT_TODAY_WIDTH: Record<TodayWidgetId, TodayWidth> = {
  atrasadas: 1,
  hoje: 1,
  caixa: 1,
  projetos: 1,
  urgentes: 2,
  preferencias: 2,
}

export const DEFAULT_TODAY_LAYOUT: TodayLayout = TODAY_WIDGET_IDS.map((id) => ({
  id,
  visible: true,
  width: DEFAULT_TODAY_WIDTH[id],
}))

const TodayLayoutEntrySchema = z.object({
  id: z.enum(TODAY_WIDGET_IDS),
  visible: z.boolean(),
  // Largura é tolerante: valor inválido ou ausente volta ao padrão do bloco.
  width: z.unknown().optional(),
})

/**
 * Normaliza a disposição do Hoje vinda de uma fonte não confiável: descarta entradas inválidas
 * ou repetidas e completa blocos faltantes no fim, visíveis. Nunca lança erro.
 */
export function normalizeTodayLayout(raw: unknown): TodayLayout {
  if (!Array.isArray(raw)) return DEFAULT_TODAY_LAYOUT.map((item) => ({ ...item }))
  const seen = new Set<TodayWidgetId>()
  const layout: TodayLayout = []
  for (const entry of raw) {
    const parsed = TodayLayoutEntrySchema.safeParse(entry)
    if (!parsed.success || seen.has(parsed.data.id)) continue
    seen.add(parsed.data.id)
    const { id, visible, width } = parsed.data
    layout.push({
      id,
      visible,
      width: width === 2 ? 2 : width === 1 ? 1 : DEFAULT_TODAY_WIDTH[id],
    })
  }
  for (const id of TODAY_WIDGET_IDS) {
    if (!seen.has(id)) layout.push({ id, visible: true, width: DEFAULT_TODAY_WIDTH[id] })
  }
  return layout
}

/**
 * Filtros salvos da tela de tarefas. Entradas inválidas ou repetidas são descartadas; o limite
 * evita crescer sem controle. Nunca lança erro.
 */
export function normalizeSavedTaskFilters(raw: unknown): SavedTaskFilter[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const filters: SavedTaskFilter[] = []
  for (const entry of raw) {
    const parsed = SavedTaskFilterSchema.safeParse(entry)
    if (!parsed.success || seen.has(parsed.data.id)) continue
    seen.add(parsed.data.id)
    filters.push(parsed.data)
    if (filters.length === SAVED_FILTERS_MAX) break
  }
  return filters
}

/** Limite de regras de aviso desativadas guardadas na conta. */
export const DISABLED_ALERT_RULES_MAX = 20

/** Ids de regras de aviso desativadas pelo usuário (ADR-039). Entradas inválidas são descartadas. */
export function normalizeDisabledAlertRules(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const ids: string[] = []
  for (const entry of raw) {
    if (typeof entry !== 'string' || entry.length === 0 || entry.length > 64) continue
    if (ids.includes(entry)) continue
    ids.push(entry)
    if (ids.length === DISABLED_ALERT_RULES_MAX) break
  }
  return ids
}

/**
 * Preferências do usuário. Valores padrão refletem o uso inicial do projeto
 * (PT-BR, Europe/Lisbon, EUR). Nunca contêm segredos.
 */
export const UserPreferencesSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  locale: z.literal('pt-BR').default('pt-BR'),
  timeZone: TimeZoneSchema.default('Europe/Lisbon'),
  currency: CurrencyCodeSchema.default('EUR'),
  theme: ThemePreferenceSchema.default('system'),
  firstDayOfWeek: WeekStartSchema.default('monday'),
  shortcutsEnabled: z.boolean().default(true),
  sidebarCollapsed: z.boolean().default(false),
  todayLayout: z
    .unknown()
    .optional()
    .transform((raw) => normalizeTodayLayout(raw)),
  savedTaskFilters: z
    .unknown()
    .optional()
    .transform((raw) => normalizeSavedTaskFilters(raw)),
  disabledAlertRules: z
    .unknown()
    .optional()
    .transform((raw) => normalizeDisabledAlertRules(raw)),
})
export type UserPreferences = z.infer<typeof UserPreferencesSchema>

export const DEFAULT_PREFERENCES: UserPreferences = UserPreferencesSchema.parse({
  schemaVersion: SCHEMA_VERSION,
})

/**
 * Lê preferências de uma fonte não confiável (ex.: localStorage). Valores inválidos
 * ou ausentes voltam ao padrão, sem lançar erro para a interface.
 */
export function parsePreferencesSafely(raw: unknown): UserPreferences {
  const result = UserPreferencesSchema.safeParse(raw)
  return result.success ? result.data : DEFAULT_PREFERENCES
}
