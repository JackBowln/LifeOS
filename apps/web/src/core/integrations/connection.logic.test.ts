import { describe, expect, it } from 'vitest'
import { IntegrationStatusSchema, SPOTIFY_READ_SCOPES } from '@lifeos/contracts'
import { connectionProblem } from './connection.logic'

const AT = '2026-12-22T10:00:00.000Z'

function status(patch: object) {
  return IntegrationStatusSchema.parse({
    provider: 'spotify',
    connected: true,
    connectedAt: AT,
    account: null,
    scopes: [...SPOTIFY_READ_SCOPES],
    ...patch,
  })
}

describe('pendência da conexão', () => {
  it('conta sem falha não tem pendência, mesmo gravada antes dos campos novos', () => {
    expect(status({})).toMatchObject({ lastSuccessAt: null, lastError: null })
    expect(connectionProblem(status({}))).toBeNull()
  })

  it('expiração, revogação e permissão que falta pedem nova conexão', () => {
    expect(connectionProblem(status({ issue: 'reauth' }))?.action).toBe('reconnect')
    const revoked = status({ lastError: { code: 'reauth', at: AT } })
    expect(connectionProblem(revoked)?.action).toBe('reconnect')
    expect(connectionProblem(status({ scopes: [] }))?.text).toMatch(/permissão/)
  })

  it('falha passageira pede para tentar de novo; usuário inexistente, para trocar a conta', () => {
    for (const code of ['unavailable', 'rate_limited']) {
      expect(connectionProblem(status({ lastError: { code, at: AT } }))?.action).toBe('retry')
    }
    const missing = status({
      provider: 'listenbrainz',
      account: 'ana',
      scopes: [],
      lastError: { code: 'user_not_found', at: AT },
    })
    expect(connectionProblem(missing)).toMatchObject({ action: 'change' })
    expect(connectionProblem(missing)?.text).toContain('ana')
  })

  it('código de erro desconhecido não esconde a conexão', () => {
    expect(status({ lastError: { code: 'novo', at: AT } }).lastError).toBeNull()
  })
})
