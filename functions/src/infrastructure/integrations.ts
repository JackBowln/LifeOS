import type { SecretParam } from 'firebase-functions/params'

/**
 * Sem `defineSecret`: ele registra a chave no projeto inteiro, e uma que falte impede publicar
 * qualquer função (LIFE-116). Colar a chave no terminal, que esconde o valor, pode trazer espaços
 * nas pontas (LIFE-115).
 */
function secret(name: string): SecretParam {
  return { name, options: {}, value: () => (process.env[name] ?? '').trim() }
}

/**
 * Segredos das integrações externas (ADR-046). Ficam no Secret Manager do projeto, nunca no
 * repositório nem no bundle do navegador. Uma função só recebe um segredo se listá-lo na opção
 * `secrets` dela. Para criar o valor: `firebase functions:secrets:set NOME`.
 *
 * Enquanto o segredo não existir, a função que o usa não é implantada, e o app mostra a
 * integração como "aguardando configuração" (ver core/integrations/status.ts).
 */
export const DISCOGS_TOKEN = secret('DISCOGS_TOKEN')
/** Chave e segredo do aplicativo no Discogs (OAuth 1.0a), para a conexão por conta. */
export const DISCOGS_CONSUMER_KEY = secret('DISCOGS_CONSUMER_KEY')
export const DISCOGS_CONSUMER_SECRET = secret('DISCOGS_CONSUMER_SECRET')
export const SPOTIFY_CLIENT_ID = secret('SPOTIFY_CLIENT_ID')
export const SPOTIFY_CLIENT_SECRET = secret('SPOTIFY_CLIENT_SECRET')
/** Cliente OAuth do Google Calendar (ADR-142). Só as funções dele recebem estes dois. */
export const GOOGLE_CALENDAR_CLIENT_ID = secret('GOOGLE_CALENDAR_CLIENT_ID')
export const GOOGLE_CALENDAR_CLIENT_SECRET = secret('GOOGLE_CALENDAR_CLIENT_SECRET')
/** Chave que cifra as senhas de app do iCloud (ADR-143): 32 bytes em base64. */
export const ICLOUD_CREDENTIAL_KEY = secret('ICLOUD_CREDENTIAL_KEY')
/** Endereços e tempo de deslocamento (ADR-144). */
export const OPENROUTESERVICE_API_KEY = secret('OPENROUTESERVICE_API_KEY')
/** OAuth App do GitHub e chave que cifra os tokens dele (ADR-146): 32 bytes em base64. */
export const GITHUB_CLIENT_ID = secret('GITHUB_CLIENT_ID')
export const GITHUB_CLIENT_SECRET = secret('GITHUB_CLIENT_SECRET')
export const GITHUB_CREDENTIAL_KEY = secret('GITHUB_CREDENTIAL_KEY')
/** Cliente OAuth do Gmail e chave que cifra os tokens dele (ADR-147): 32 bytes em base64. */
export const GMAIL_CLIENT_ID = secret('GMAIL_CLIENT_ID')
export const GMAIL_CLIENT_SECRET = secret('GMAIL_CLIENT_SECRET')
export const GMAIL_CREDENTIAL_KEY = secret('GMAIL_CREDENTIAL_KEY')
export const RESEND_API_KEY = secret('RESEND_API_KEY')

/** Nomes dos segredos, iguais aos de apps/web/.env.example. Um teste confere essa correspondência. */
export const INTEGRATION_SECRET_NAMES = [
  'DISCOGS_TOKEN',
  'DISCOGS_CONSUMER_KEY',
  'DISCOGS_CONSUMER_SECRET',
  'SPOTIFY_CLIENT_ID',
  'SPOTIFY_CLIENT_SECRET',
  'GOOGLE_CALENDAR_CLIENT_ID',
  'GOOGLE_CALENDAR_CLIENT_SECRET',
  'ICLOUD_CREDENTIAL_KEY',
  'OPENROUTESERVICE_API_KEY',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GITHUB_CREDENTIAL_KEY',
  'GMAIL_CLIENT_ID',
  'GMAIL_CLIENT_SECRET',
  'GMAIL_CREDENTIAL_KEY',
  'RESEND_API_KEY',
] as const
