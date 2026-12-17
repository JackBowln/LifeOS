import { createHash, randomBytes } from 'node:crypto'

/**
 * Montagem de requisições aos provedores (ADR-047). Funções puras: não chamam a rede e não leem
 * segredos do ambiente. Quem chama passa os valores e executa a requisição.
 */

export interface HttpRequest {
  url: string
  method: 'GET' | 'POST'
  headers: Record<string, string>
  body?: string
}

// ---------- Spotify (Authorization Code) ----------

export function spotifyAuthorizeUrl(input: {
  clientId: string
  redirectUri: string
  state: string
  scope: string
}): string {
  const url = new URL('https://accounts.spotify.com/authorize')
  url.searchParams.set('client_id', input.clientId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('redirect_uri', input.redirectUri)
  url.searchParams.set('state', input.state)
  url.searchParams.set('scope', input.scope)
  return url.toString()
}

export function spotifyTokenRequest(input: {
  code: string
  redirectUri: string
  clientId: string
  clientSecret: string
}): HttpRequest {
  const basic = Buffer.from(`${input.clientId}:${input.clientSecret}`).toString('base64')
  return {
    url: 'https://accounts.spotify.com/api/token',
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: input.code,
      redirect_uri: input.redirectUri,
    }).toString(),
  }
}

// ---------- Last.fm (autenticação web com api_sig) ----------

export function lastfmAuthorizeUrl(input: { apiKey: string; callback: string }): string {
  const url = new URL('https://www.last.fm/api/auth/')
  url.searchParams.set('api_key', input.apiKey)
  url.searchParams.set('cb', input.callback)
  return url.toString()
}

/**
 * Assinatura da Last.fm: parâmetros em ordem alfabética, nome seguido do valor, segredo no fim,
 * MD5 em hexadecimal. `format` não entra na assinatura.
 */
export function lastfmSignature(params: Record<string, string>, sharedSecret: string): string {
  const base = Object.keys(params)
    .sort()
    .map((key) => `${key}${params[key]}`)
    .join('')
  return createHash('md5')
    .update(base + sharedSecret, 'utf8')
    .digest('hex')
}

export function lastfmSessionRequest(input: {
  apiKey: string
  sharedSecret: string
  token: string
}): HttpRequest {
  const signed = { method: 'auth.getSession', api_key: input.apiKey, token: input.token }
  const apiSig = lastfmSignature(signed, input.sharedSecret)
  return {
    url: 'https://ws.audioscrobbler.com/2.0/',
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...signed, api_sig: apiSig, format: 'json' }).toString(),
  }
}

// ---------- Discogs (OAuth 1.0a com assinatura PLAINTEXT, sobre HTTPS) ----------

const DISCOGS_USER_AGENT = 'LifeOS/0.1 (+https://life-os-c856a.web.app)'

/** Nonce e timestamp são injetados para os testes; em produção vêm de crypto e do relógio. */
export interface OAuthNonce {
  nonce: string
  timestamp: string
}

export function newOAuthNonce(): OAuthNonce {
  return {
    nonce: randomBytes(16).toString('hex'),
    timestamp: String(Math.floor(Date.now() / 1000)),
  }
}

/** Cabeçalho Authorization do OAuth 1.0a com assinatura PLAINTEXT: "segredo&segredo-do-token". */
export function discogsAuthorizationHeader(input: {
  consumerKey: string
  consumerSecret: string
  tokenSecret?: string
  token?: string
  callback?: string
  verifier?: string
  nonce: OAuthNonce
}): string {
  const fields: [string, string][] = [
    ['oauth_consumer_key', input.consumerKey],
    ['oauth_nonce', input.nonce.nonce],
    ['oauth_signature_method', 'PLAINTEXT'],
    ['oauth_timestamp', input.nonce.timestamp],
    ['oauth_signature', `${input.consumerSecret}&${input.tokenSecret ?? ''}`],
  ]
  if (input.token) fields.push(['oauth_token', input.token])
  if (input.callback) fields.push(['oauth_callback', input.callback])
  if (input.verifier) fields.push(['oauth_verifier', input.verifier])
  return `OAuth ${fields.map(([key, value]) => `${key}="${encodeURIComponent(value)}"`).join(', ')}`
}

export function discogsRequestTokenRequest(input: {
  consumerKey: string
  consumerSecret: string
  callback: string
  nonce: OAuthNonce
}): HttpRequest {
  return {
    url: 'https://api.discogs.com/oauth/request_token',
    method: 'POST',
    headers: {
      Authorization: discogsAuthorizationHeader(input),
      'User-Agent': DISCOGS_USER_AGENT,
    },
  }
}

export function discogsAuthorizeUrl(token: string): string {
  const url = new URL('https://www.discogs.com/oauth/authorize')
  url.searchParams.set('oauth_token', token)
  return url.toString()
}

export function discogsAccessTokenRequest(input: {
  consumerKey: string
  consumerSecret: string
  token: string
  tokenSecret: string
  verifier: string
  nonce: OAuthNonce
}): HttpRequest {
  return {
    url: 'https://api.discogs.com/oauth/access_token',
    method: 'POST',
    headers: {
      Authorization: discogsAuthorizationHeader(input),
      'User-Agent': DISCOGS_USER_AGENT,
    },
  }
}

/** Lê respostas no formato chave=valor&chave=valor (usado pelo Discogs). */
export function parseFormBody(text: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(text))
}
