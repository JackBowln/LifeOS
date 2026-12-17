import { describe, expect, it } from 'vitest'
import {
  CompleteIntegrationInputSchema,
  StartIntegrationInputSchema,
  integrationCallbackPath,
} from './index'

describe('integrationCallbackPath', () => {
  it('monta a rota de retorno de cada provedor', () => {
    expect(integrationCallbackPath('spotify')).toBe('/integracoes/spotify/callback')
    expect(integrationCallbackPath('discogs')).toBe('/integracoes/discogs/callback')
  })
})

describe('StartIntegrationInputSchema', () => {
  it('aceita só a origem do app', () => {
    expect(
      StartIntegrationInputSchema.safeParse({
        provider: 'spotify',
        origin: 'http://127.0.0.1:5173',
      }).success,
    ).toBe(true)
    expect(
      StartIntegrationInputSchema.safeParse({
        provider: 'spotify',
        origin: 'https://life-os-c856a.web.app/outra',
      }).success,
    ).toBe(false)
  })

  it('recusa provedor desconhecido', () => {
    expect(
      StartIntegrationInputSchema.safeParse({ provider: 'youtube', origin: 'https://a.example' })
        .success,
    ).toBe(false)
  })
})

describe('CompleteIntegrationInputSchema', () => {
  it('exige os parâmetros de cada provedor', () => {
    expect(
      CompleteIntegrationInputSchema.safeParse({ provider: 'spotify', code: 'c', state: 's' })
        .success,
    ).toBe(true)
    expect(
      CompleteIntegrationInputSchema.safeParse({ provider: 'lastfm', token: 't' }).success,
    ).toBe(true)
    expect(
      CompleteIntegrationInputSchema.safeParse({
        provider: 'discogs',
        oauthToken: 'a',
        oauthVerifier: 'b',
      }).success,
    ).toBe(true)
    expect(
      CompleteIntegrationInputSchema.safeParse({ provider: 'spotify', code: 'c' }).success,
    ).toBe(false)
    expect(
      CompleteIntegrationInputSchema.safeParse({ provider: 'lastfm', token: '' }).success,
    ).toBe(false)
  })
})
