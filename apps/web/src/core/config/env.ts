import { z } from 'zod'
import { CurrencyCodeSchema, TimeZoneSchema } from '@lifeos/contracts'

/**
 * Configuração pública do front-end, validada em tempo de execução.
 * Somente variáveis VITE_* chegam aqui; segredos nunca são compilados no bundle.
 */
const EnvSchema = z.object({
  VITE_APP_NAME: z.string().min(1).default('LifeOS'),
  VITE_DEFAULT_LOCALE: z.literal('pt-BR').default('pt-BR'),
  VITE_DEFAULT_TIMEZONE: TimeZoneSchema.default('Europe/Lisbon'),
  VITE_DEFAULT_CURRENCY: CurrencyCodeSchema.default('EUR'),
  // Em desenvolvimento o padrão são os emuladores; em build de produção, não.
  VITE_USE_FIREBASE_EMULATORS: z
    .enum(['true', 'false'])
    .default(import.meta.env.DEV ? 'true' : 'false')
    .transform((value) => value === 'true'),
  // Depende de segredos e funções que o dono publica (ADR-142): sem isso, o botão só daria erro.
  VITE_GOOGLE_CALENDAR: z.enum(['true', 'false']).optional(),
  // Mesmo caso, com a chave que cifra as senhas de app (ADR-143).
  VITE_ICLOUD_CALENDAR: z.enum(['true', 'false']).optional(),
  // Mesmo caso, com a chave do openrouteservice (ADR-144).
  VITE_MAPS: z.enum(['true', 'false']).optional(),
  // Mesmo caso, com o OAuth App e a chave que cifra os tokens (ADR-146).
  VITE_GITHUB: z.enum(['true', 'false']).optional(),
  // Mesmo caso, com o cliente OAuth do Gmail e a chave que cifra os tokens (ADR-147).
  VITE_GMAIL: z.enum(['true', 'false']).optional(),
  // Mesmo caso, com o domínio verificado no Resend (ADR-145).
  VITE_EMAIL: z.enum(['true', 'false']).optional(),
  // Não tem segredo, mas também depende de funções publicadas (ADR-149).
  VITE_MCP: z.enum(['true', 'false']).optional(),
  // Depende da API do Google Cloud, do orçamento e das funções publicadas (ADR-150).
  VITE_ASSISTANT: z.enum(['true', 'false']).optional(),
})

const parsed = EnvSchema.safeParse(import.meta.env)

if (!parsed.success) {
  console.warn('[LifeOS] Variáveis de ambiente inválidas; usando padrões.', parsed.error.issues)
}

/** Valores padrão são aplicados quando alguma variável é inválida ou ausente. */
const values = parsed.success ? parsed.data : EnvSchema.parse({})

export const env = {
  appName: values.VITE_APP_NAME,
  defaultLocale: values.VITE_DEFAULT_LOCALE,
  defaultTimeZone: values.VITE_DEFAULT_TIMEZONE,
  defaultCurrency: values.VITE_DEFAULT_CURRENCY,
  useFirebaseEmulators: values.VITE_USE_FIREBASE_EMULATORS,
  googleCalendar: values.VITE_GOOGLE_CALENDAR
    ? values.VITE_GOOGLE_CALENDAR === 'true'
    : values.VITE_USE_FIREBASE_EMULATORS,
  icloudCalendar: values.VITE_ICLOUD_CALENDAR
    ? values.VITE_ICLOUD_CALENDAR === 'true'
    : values.VITE_USE_FIREBASE_EMULATORS,
  email: values.VITE_EMAIL ? values.VITE_EMAIL === 'true' : values.VITE_USE_FIREBASE_EMULATORS,
  github: values.VITE_GITHUB ? values.VITE_GITHUB === 'true' : values.VITE_USE_FIREBASE_EMULATORS,
  gmail: values.VITE_GMAIL ? values.VITE_GMAIL === 'true' : values.VITE_USE_FIREBASE_EMULATORS,
  mcp: values.VITE_MCP ? values.VITE_MCP === 'true' : values.VITE_USE_FIREBASE_EMULATORS,
  assistant: values.VITE_ASSISTANT
    ? values.VITE_ASSISTANT === 'true'
    : values.VITE_USE_FIREBASE_EMULATORS,
  maps: values.VITE_MAPS ? values.VITE_MAPS === 'true' : values.VITE_USE_FIREBASE_EMULATORS,
} as const

export type AppEnv = typeof env
