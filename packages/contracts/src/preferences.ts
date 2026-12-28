import { z } from 'zod'
import { normalizeHolidays } from './holidays'
import { normalizePracticeGoals } from './practice'
import { CurrencyCodeSchema, SCHEMA_VERSION, TimeZoneSchema } from './primitives'
import {
  SAVED_FILTERS_MAX,
  SavedTaskFilterSchema,
  TASK_STATUSES,
  TaskStatusSchema,
  type SavedTaskFilter,
  type TaskStatus,
} from './work'

export const ThemePreferenceSchema = z.enum(['light', 'dark', 'system'])
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>

export const WeekStartSchema = z.enum(['sunday', 'monday'])
export type WeekStart = z.infer<typeof WeekStartSchema>

/**
 * Blocos da tela Hoje, na ordem padrão. A disposição (ocultar, ordem e largura) é
 * guardada nas preferências da conta (ADR-036).
 */
export const TODAY_WIDGET_IDS = [
  'urgentes',
  'atrasadas',
  'hoje',
  'caixa',
  'projetos',
  'musica',
  'habitos',
  'despesas',
  'folgas',
  'preferencias',
  'github',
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
  musica: 2,
  urgentes: 2,
  habitos: 2,
  despesas: 2,
  folgas: 2,
  preferencias: 2,
  github: 2,
}

/** Depende de uma conta conectada: só aparece para quem o adicionar (ADR-146). */
const startsVisible = (id: TodayWidgetId) => id !== 'github'

export const DEFAULT_TODAY_LAYOUT: TodayLayout = TODAY_WIDGET_IDS.map((id) => ({
  id,
  visible: startsVisible(id),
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
 * ou repetidas e completa blocos faltantes no fim, como no padrão. Nunca lança erro.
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
    if (!seen.has(id)) {
      layout.push({ id, visible: startsVisible(id), width: DEFAULT_TODAY_WIDTH[id] })
    }
  }
  return layout
}

/** Cores das colunas do Kanban: tokens semânticos do tema. O nome da coluna também aparece em texto. */
export const BOARD_COLORS = ['neutral', 'info', 'success', 'warning', 'danger', 'primary'] as const
export type BoardColor = (typeof BOARD_COLORS)[number]

export const BOARD_NAME_MAX = 40
export const BOARD_WIP_MAX = 99

/**
 * Coluna do Kanban. Ela só muda a apresentação: o estado canônico (`status`) continua o mesmo
 * para listas, prazos, dependências e recorrência. Uma coluna por estado, no máximo.
 */
export const BoardColumnSchema = z.object({
  status: TaskStatusSchema,
  name: z.string().trim().min(1).max(BOARD_NAME_MAX).optional(),
  color: z.enum(BOARD_COLORS).default('neutral'),
  hidden: z.boolean().default(false),
  wipLimit: z.number().int().min(1).max(BOARD_WIP_MAX).nullable().default(null),
})
export type BoardColumn = z.infer<typeof BoardColumnSchema>

/**
 * Colunas na ordem escolhida. Entradas inválidas ou repetidas são descartadas, estados faltantes
 * voltam no fim com o padrão, e o quadro nunca fica sem coluna visível. Nunca lança erro.
 */
export function normalizeBoardColumns(raw: unknown): BoardColumn[] {
  const seen = new Set<TaskStatus>()
  const columns: BoardColumn[] = []
  for (const entry of Array.isArray(raw) ? raw : []) {
    const parsed = BoardColumnSchema.safeParse(entry)
    if (!parsed.success || seen.has(parsed.data.status)) continue
    seen.add(parsed.data.status)
    columns.push(parsed.data)
  }
  for (const status of TASK_STATUSES) {
    if (!seen.has(status)) columns.push(BoardColumnSchema.parse({ status }))
  }
  if (columns.every((column) => column.hidden)) {
    return columns.map((column) => ({ ...column, hidden: false }))
  }
  return columns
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
  boardColumns: z
    .unknown()
    .optional()
    .transform((raw) => normalizeBoardColumns(raw)),
  practiceGoals: z
    .unknown()
    .optional()
    .transform((raw) => normalizePracticeGoals(raw)),
  holidays: z
    .unknown()
    .optional()
    .transform((raw) => normalizeHolidays(raw)),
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
