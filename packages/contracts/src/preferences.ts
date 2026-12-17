import { z } from 'zod'
import { CurrencyCodeSchema, SCHEMA_VERSION, TimeZoneSchema } from './primitives'

export const ThemePreferenceSchema = z.enum(['light', 'dark', 'system'])
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>

export const WeekStartSchema = z.enum(['sunday', 'monday'])
export type WeekStart = z.infer<typeof WeekStartSchema>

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
