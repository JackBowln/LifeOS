import { z } from 'zod'
import { UtcInstantSchema } from './primitives'

/**
 * Issues e PRs do GitHub, só leitura (ADR-146). A lista vem do GitHub a cada leitura e não é gravada:
 * a conta guarda só a conexão e os nomes dos repositórios escolhidos.
 */

/** O OAuth App não tem permissão só de leitura para repositório privado: esta também dá escrita. */
export const GITHUB_SCOPE = 'repo'

export const GITHUB_REPOSITORIES_MAX = 20

/** "dono/nome". Entra no caminho da chamada ao GitHub: "." e ".." levariam a outro endereço. */
export const GitHubRepositoryNameSchema = z
  .string()
  .max(140)
  .regex(/^[A-Za-z0-9_-]+\/(?!\.{1,2}$)[A-Za-z0-9._-]+$/, 'Repositório inválido')

export const SaveGitHubRepositoriesInputSchema = z.object({
  repositories: z
    .array(GitHubRepositoryNameSchema)
    .max(GITHUB_REPOSITORIES_MAX, `Escolha até ${GITHUB_REPOSITORIES_MAX} repositórios`)
    .transform((names) => [...new Set(names)]),
})
export type SaveGitHubRepositoriesInput = z.infer<typeof SaveGitHubRepositoriesInputSchema>

/** Repositórios que a conta alcança, para a escolha. */
export const GitHubRepositoriesSchema = z.object({
  available: z.array(z.object({ name: GitHubRepositoryNameSchema, private: z.boolean() })),
  selected: z.array(GitHubRepositoryNameSchema),
  /** A conta alcança mais repositórios do que os lidos. */
  truncated: z.boolean(),
})
export type GitHubRepositories = z.infer<typeof GitHubRepositoriesSchema>

export const GitHubItemSchema = z.object({
  kind: z.enum(['issue', 'pull']),
  repository: GitHubRepositoryNameSchema,
  number: z.number().int().positive(),
  title: z.string().max(300),
  url: z.string().startsWith('https://github.com/').max(500),
  author: z.string().max(100).nullable(),
  updatedAt: UtcInstantSchema,
  draft: z.boolean(),
})
export type GitHubItem = z.infer<typeof GitHubItemSchema>

export const GitHubOverviewSchema = z.object({
  connected: z.boolean(),
  repositories: z.array(GitHubRepositoryNameSchema),
  /** Abertos, com a mudança mais recente primeiro. */
  items: z.array(GitHubItemSchema),
  /** Repositórios com mais itens abertos do que os lidos. */
  partial: z.array(GitHubRepositoryNameSchema),
  /** Repositórios que o GitHub não deixou ler: apagados, ou sem acesso. */
  denied: z.array(GitHubRepositoryNameSchema),
})
export type GitHubOverview = z.infer<typeof GitHubOverviewSchema>
