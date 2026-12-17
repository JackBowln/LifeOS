import { describe, expect, it } from 'vitest'
import { callbackInput, isIntegrationProvider } from './callback'

describe('isIntegrationProvider', () => {
  it('aceita só os provedores conhecidos', () => {
    expect(isIntegrationProvider('spotify')).toBe(true)
    expect(isIntegrationProvider('lastfm')).toBe(true)
    expect(isIntegrationProvider('discogs')).toBe(true)
    expect(isIntegrationProvider('youtube')).toBe(false)
  })
})

describe('callbackInput', () => {
  it('Spotify: código e estado viram a entrada da conclusão', () => {
    expect(callbackInput('spotify', { code: 'c', state: 's' })).toEqual({
      ok: true,
      input: { provider: 'spotify', code: 'c', state: 's' },
    })
  })

  it('Last.fm e Discogs usam os parâmetros de cada um', () => {
    expect(callbackInput('lastfm', { token: 'tok' })).toEqual({
      ok: true,
      input: { provider: 'lastfm', token: 'tok' },
    })
    expect(callbackInput('discogs', { oauth_token: 'a', oauth_verifier: 'b' })).toEqual({
      ok: true,
      input: { provider: 'discogs', oauthToken: 'a', oauthVerifier: 'b' },
    })
  })

  it('quando o serviço devolveu erro, explica e não monta entrada', () => {
    const result = callbackInput('spotify', { error: 'access_denied' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toContain('Nada foi conectado')
  })

  it('retorno incompleto vira mensagem, sem enviar nada', () => {
    const result = callbackInput('discogs', { oauth_token: 'a' })
    expect(result.ok).toBe(false)
  })
})
