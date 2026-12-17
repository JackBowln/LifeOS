import { defineSecret } from 'firebase-functions/params'

/**
 * Segredos das integrações externas (ADR-046). Ficam no Secret Manager do projeto, nunca no
 * repositório nem no bundle do navegador. Uma função só recebe um segredo se listá-lo na opção
 * `secrets` dela. Para criar o valor: `firebase functions:secrets:set NOME`.
 *
 * Enquanto o segredo não existir, a função que o usa não é implantada, e o app mostra a
 * integração como "aguardando configuração" (ver core/integrations/status.ts).
 */
export const DISCOGS_TOKEN = defineSecret('DISCOGS_TOKEN')
/** Chave e segredo do aplicativo no Discogs (OAuth 1.0a), para a conexão por conta. */
export const DISCOGS_CONSUMER_KEY = defineSecret('DISCOGS_CONSUMER_KEY')
export const DISCOGS_CONSUMER_SECRET = defineSecret('DISCOGS_CONSUMER_SECRET')
export const LASTFM_API_KEY = defineSecret('LASTFM_API_KEY')
export const LASTFM_SHARED_SECRET = defineSecret('LASTFM_SHARED_SECRET')
export const SPOTIFY_CLIENT_ID = defineSecret('SPOTIFY_CLIENT_ID')
export const SPOTIFY_CLIENT_SECRET = defineSecret('SPOTIFY_CLIENT_SECRET')
export const RESEND_API_KEY = defineSecret('RESEND_API_KEY')

/** Nomes dos segredos, iguais aos de apps/web/.env.example. Um teste confere essa correspondência. */
export const INTEGRATION_SECRET_NAMES = [
  'DISCOGS_TOKEN',
  'DISCOGS_CONSUMER_KEY',
  'DISCOGS_CONSUMER_SECRET',
  'LASTFM_API_KEY',
  'LASTFM_SHARED_SECRET',
  'SPOTIFY_CLIENT_ID',
  'SPOTIFY_CLIENT_SECRET',
  'RESEND_API_KEY',
] as const
