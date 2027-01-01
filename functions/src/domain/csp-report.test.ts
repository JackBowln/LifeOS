import { describe, expect, it } from 'vitest'
import { readCspReport } from './csp-report'

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
const report = (fields: Record<string, unknown>) =>
  readCspReport(
    encode({
      'csp-report': {
        'document-uri': 'https://app.test/convite/segredo?token=abc',
        'effective-directive': 'connect-src',
        'blocked-uri': 'https://fora.test/caminho?q=pessoal',
        ...fields,
      },
    }),
  )

describe('readCspReport', () => {
  it('guarda a regra e as origens, sem caminho completo nem query', () => {
    expect(report({ 'source-file': 'https://app.test/assets/a.js?x=1' })).toEqual({
      directive: 'connect-src',
      blocked: 'https://fora.test',
      page: '/convite',
      source: 'https://app.test',
    })
  })

  it('aceita código embutido, esquemas e o campo antigo da regra', () => {
    expect(report({ 'blocked-uri': 'inline' })?.blocked).toBe('inline')
    expect(report({ 'blocked-uri': 'data' })?.blocked).toBe('data')
    expect(report({ 'blocked-uri': 'blob:https://app.test/1-2' })?.blocked).toBe('blob')
    expect(
      report({ 'effective-directive': undefined, 'violated-directive': "img-src 'self'" })
        ?.directive,
    ).toBe('img-src')
  })

  it('ignora extensões do navegador', () => {
    expect(report({ 'blocked-uri': 'chrome-extension://abc/x.js' })).toBeUndefined()
    expect(report({ 'source-file': 'moz-extension://abc/x.js' })).toBeUndefined()
    expect(report({ 'blocked-uri': 'safari-web-extension' })).toBeUndefined()
  })

  it('recusa o que não é aviso do navegador', () => {
    expect(readCspReport(undefined)).toBeUndefined()
    expect(readCspReport(new TextEncoder().encode('{'))).toBeUndefined()
    for (const body of [null, 1, [], {}, { 'csp-report': null }])
      expect(readCspReport(encode(body))).toBeUndefined()
    expect(report({ 'effective-directive': 'x\nfalso' })).toBeUndefined()
    expect(report({ 'blocked-uri': 'texto livre\n' })).toBeUndefined()
    expect(report({ 'script-sample': 'a'.repeat(10_001) })).toBeUndefined()
  })
})
