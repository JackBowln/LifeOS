import { createHash } from 'node:crypto'
import { z } from 'zod'
import { GITHUB_SCOPE, GitHubItemSchema, type GitHubItem } from '@lifeos/contracts'
import type { HttpRequest } from './providers'

/**
 * GitHub, só leitura (ADR-146). Funções puras: montam as requisições e traduzem as respostas. O token
 * também permite escrever; por isso a API de dados só tem `githubRead`, que é sempre GET.
 */

const API = 'https://api.github.com'
const COMMON = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'LifeOS',
  'X-GitHub-Api-Version': '2026-03-10',
}
export const GITHUB_PAGE_SIZE = 100

interface GitHubClient {
  clientId: string
  clientSecret: string
}

export function githubAuthorizeUrl(input: {
  clientId: string
  redirectUri: string
  state: string
  verifier: string
}): string {
  const url = new URL('https://github.com/login/oauth/authorize')
  url.searchParams.set('client_id', input.clientId)
  url.searchParams.set('redirect_uri', input.redirectUri)
  url.searchParams.set('state', input.state)
  url.searchParams.set('scope', GITHUB_SCOPE)
  url.searchParams.set(
    'code_challenge',
    createHash('sha256').update(input.verifier).digest('base64url'),
  )
  url.searchParams.set('code_challenge_method', 'S256')
  // Sem isto, o GitHub usa direto a conta já aberta no navegador e não deixa trocar.
  url.searchParams.set('prompt', 'select_account')
  return url.toString()
}

function tokenRequest(client: GitHubClient, fields: Record<string, string>): HttpRequest {
  return {
    url: 'https://github.com/login/oauth/access_token',
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'LifeOS',
    },
    body: new URLSearchParams({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      ...fields,
    }).toString(),
  }
}

export function githubTokenRequest(
  input: GitHubClient & { code: string; redirectUri: string; verifier: string },
): HttpRequest {
  return tokenRequest(input, {
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.verifier,
  })
}

export function githubRefreshRequest(input: GitHubClient & { refreshToken: string }): HttpRequest {
  return tokenRequest(input, { grant_type: 'refresh_token', refresh_token: input.refreshToken })
}

/** Retira a autorização do LifeOS na conta da pessoa, com todos os tokens dela. */
export function githubRevokeRequest(input: GitHubClient & { accessToken: string }): HttpRequest {
  const basic = Buffer.from(`${input.clientId}:${input.clientSecret}`).toString('base64')
  return {
    url: `${API}/applications/${encodeURIComponent(input.clientId)}/grant`,
    method: 'DELETE',
    headers: { ...COMMON, Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ access_token: input.accessToken }),
  }
}

// ---------- Leitura ----------

export function githubRead(path: string, token: string): HttpRequest & { method: 'GET' } {
  return {
    url: `${API}${path}`,
    method: 'GET',
    headers: { ...COMMON, Authorization: `Bearer ${token}` },
  }
}

export const githubRepositoriesPath = (page: number) =>
  `/user/repos?sort=pushed&per_page=${GITHUB_PAGE_SIZE}&page=${page}`

/** Traz issues e PRs juntos. */
export const githubItemsPath = (repository: string, page: number) =>
  `/repos/${repository}/issues?state=open&sort=updated&per_page=${GITHUB_PAGE_SIZE}&page=${page}`

const Account = z.object({ login: z.string().min(1).max(100) })
export function parseGitHubAccount(body: unknown): string | null {
  const parsed = Account.safeParse(body)
  return parsed.success ? parsed.data.login : null
}

const Repository = z.object({
  full_name: z.string(),
  private: z.boolean(),
  archived: z.boolean().default(false),
})

/** Arquivados ficam fora: neles nada muda. */
export function parseGitHubRepositories(body: unknown[]): { name: string; private: boolean }[] {
  return body.flatMap((entry) => {
    const parsed = Repository.safeParse(entry)
    if (!parsed.success || parsed.data.archived) return []
    return [{ name: parsed.data.full_name, private: parsed.data.private }]
  })
}

const Item = z.object({
  number: z.number(),
  title: z.string(),
  html_url: z.string(),
  updated_at: z.string(),
  user: z.object({ login: z.string() }).nullish(),
  draft: z.boolean().nullish(),
  /** Só os PRs têm este campo. */
  pull_request: z.unknown().optional(),
})

/** Item fora do formato é ignorado, sem derrubar a lista. */
export function parseGitHubItems(repository: string, body: unknown[]): GitHubItem[] {
  return body.flatMap((entry) => {
    const raw = Item.safeParse(entry)
    if (!raw.success) return []
    const updated = new Date(raw.data.updated_at)
    if (Number.isNaN(updated.getTime())) return []
    const item = GitHubItemSchema.safeParse({
      kind: raw.data.pull_request ? 'pull' : 'issue',
      repository,
      number: raw.data.number,
      title: raw.data.title.slice(0, 300),
      url: raw.data.html_url,
      author: raw.data.user?.login ?? null,
      updatedAt: updated.toISOString(),
      draft: raw.data.draft ?? false,
    })
    return item.success ? [item.data] : []
  })
}

/** O limite de uso vem como 429 ou como 403, igual ao de falta de acesso: os cabeçalhos distinguem. */
export function isGitHubRateLimit(
  status: number | undefined,
  headers: { get(name: string): string | null } | undefined,
): boolean {
  if (status === 429) return true
  return (
    status === 403 &&
    (headers?.get('x-ratelimit-remaining') === '0' || Boolean(headers?.get('retry-after')))
  )
}
