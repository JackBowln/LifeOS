import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './auth.errors'

describe('authErrorMessage', () => {
  it('traduz códigos conhecidos para PT-BR', () => {
    expect(authErrorMessage({ code: 'auth/invalid-credential' })).toBe(
      'E-mail ou senha incorretos.',
    )
  })

  it('explica a recusa de vinculação sem fundir contas', () => {
    expect(authErrorMessage({ code: 'auth/credential-already-in-use' })).toMatch(
      /Não unimos contas/,
    )
  })

  it('não expõe códigos desconhecidos nem detalhes técnicos', () => {
    expect(authErrorMessage({ code: 'auth/internal-x' })).toBe(
      'Não foi possível concluir agora. Tente novamente.',
    )
    expect(authErrorMessage(new Error('stack'))).toBe(
      'Não foi possível concluir agora. Tente novamente.',
    )
  })
})
