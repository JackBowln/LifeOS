import { describe, expect, it } from 'vitest'
import { resolveAuthRedirect, safeInternalPath } from './guard'

const base = { requiresAuth: true, guestOnly: false, fullPath: '/tarefas?x=1' }

describe('resolveAuthRedirect', () => {
  it('leva visitante de rota protegida ao login, preservando o destino', () => {
    expect(resolveAuthRedirect({ ...base, gate: 'signed-out' })).toBe(
      '/entrar?redirect=%2Ftarefas%3Fx%3D1',
    )
  })

  it('deixa passar quem está autenticado', () => {
    expect(resolveAuthRedirect({ ...base, gate: 'signed-in' })).toBeUndefined()
  })

  it('manda quem já entrou para longe da tela de login', () => {
    expect(
      resolveAuthRedirect({
        requiresAuth: false,
        guestOnly: true,
        fullPath: '/entrar',
        gate: 'signed-in',
      }),
    ).toBe('/hoje')
  })

  it('sem Firebase configurado (modo local), nada é bloqueado', () => {
    expect(resolveAuthRedirect({ ...base, gate: 'unavailable' })).toBeUndefined()
  })

  it('não decide enquanto a sessão está carregando', () => {
    expect(resolveAuthRedirect({ ...base, gate: 'loading' })).toBeUndefined()
  })
})

describe('safeInternalPath', () => {
  it('aceita caminhos internos', () => {
    expect(safeInternalPath('/espacos')).toBe('/espacos')
  })

  it('rejeita redirecionamento para outro domínio ou protocolo', () => {
    expect(safeInternalPath('https://evil.example')).toBe('/hoje')
    expect(safeInternalPath('//evil.example')).toBe('/hoje')
    expect(safeInternalPath('/\\evil.example')).toBe('/hoje')
    expect(safeInternalPath(null)).toBe('/hoje')
  })
})
