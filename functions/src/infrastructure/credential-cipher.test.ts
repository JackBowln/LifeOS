import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { isCredentialKey, openCredential, sealCredential } from './credential-cipher'

const KEY = randomBytes(32).toString('base64')

describe('cifra de credenciais', () => {
  it('abre só com a mesma chave e o mesmo contexto, e nunca repete o texto cifrado', () => {
    const sealed = sealCredential('segredo é', KEY, 'ana|icloud|1')
    expect(sealed).not.toContain('segredo')
    expect(openCredential(sealed, KEY, 'ana|icloud|1')).toBe('segredo é')
    expect(sealCredential('segredo é', KEY, 'ana|icloud|1')).not.toBe(sealed)
    expect(openCredential(sealed, KEY, 'bia|icloud|1')).toBeNull()
    expect(openCredential(sealed, randomBytes(32).toString('base64'), 'ana|icloud|1')).toBeNull()
  })

  it('texto alterado ou fora do formato não abre', () => {
    const parts = sealCredential('segredo', KEY, 'c').split('.')
    parts[3] = Buffer.from('trocado').toString('base64')
    expect(openCredential(parts.join('.'), KEY, 'c')).toBeNull()
    for (const text of ['', 'v1', 'v2.a.b.c', 'v1.a.b.c']) {
      expect(openCredential(text, KEY, 'c'), text).toBeNull()
    }
  })

  it('só aceita chave de 32 bytes', () => {
    expect(isCredentialKey(KEY)).toBe(true)
    for (const key of ['', 'curta', randomBytes(16).toString('base64')]) {
      expect(isCredentialKey(key)).toBe(false)
      expect(() => sealCredential('x', key, 'c')).toThrow()
    }
  })
})
