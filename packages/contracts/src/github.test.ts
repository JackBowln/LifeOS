import { describe, expect, it } from 'vitest'
import {
  GITHUB_REPOSITORIES_MAX,
  GitHubRepositoryNameSchema,
  SaveGitHubRepositoriesInputSchema,
} from './github'

describe('repositórios do GitHub', () => {
  it('aceita nomes reais e recusa o que mudaria o endereço da chamada', () => {
    for (const name of ['ana/app', 'Org-1/.github', 'empresa_x/site.v2']) {
      expect(GitHubRepositoryNameSchema.safeParse(name).success, name).toBe(true)
    }
    for (const name of [
      'ana',
      'ana/..',
      'ana/.',
      '../user',
      'ana/app/pulls',
      'ana/app?x=1',
      'a b/c',
    ]) {
      expect(GitHubRepositoryNameSchema.safeParse(name).success, name).toBe(false)
    }
  })

  it('tira repetidos e limita a quantidade', () => {
    const parse = (repositories: string[]) =>
      SaveGitHubRepositoriesInputSchema.safeParse({ repositories })
    expect(parse(['ana/app', 'ana/app']).data?.repositories).toEqual(['ana/app'])
    const many = Array.from({ length: GITHUB_REPOSITORIES_MAX + 1 }, (_, index) => `ana/r${index}`)
    expect(parse(many).success).toBe(false)
  })
})
