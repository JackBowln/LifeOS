import { describe, expect, it } from 'vitest'
import { discogsAuthorizationHeader, spotifyAuthorizeUrl } from './providers'

describe('discogsAuthorizationHeader', () => {
  it('assina com PLAINTEXT: segredo do consumidor e segredo do token', () => {
    const header = discogsAuthorizationHeader({
      consumerKey: 'key',
      consumerSecret: 'csec',
      tokenSecret: 'tsec',
      token: 'tok',
      nonce: { nonce: 'n', timestamp: '1' },
    })
    expect(header.startsWith('OAuth ')).toBe(true)
    expect(header).toContain(`oauth_signature="${encodeURIComponent('csec&tsec')}"`)
    expect(header).toContain('oauth_token="tok"')
  })
})

describe('spotifyAuthorizeUrl', () => {
  it('codifica a rota de retorno e o estado', () => {
    const url = new URL(
      spotifyAuthorizeUrl({
        clientId: 'id',
        redirectUri: 'http://127.0.0.1:5173/integracoes/spotify/callback',
        state: 's',
        scope: 'user-read-recently-played',
      }),
    )
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://127.0.0.1:5173/integracoes/spotify/callback',
    )
    expect(url.searchParams.get('response_type')).toBe('code')
  })
})
