/** Estado de autenticação visto pelas rotas. "unavailable" = sem Firebase: modo local, sem contas. */
export type AuthGate = 'loading' | 'signed-out' | 'signed-in' | 'unavailable'

export interface GuardInput {
  requiresAuth: boolean
  guestOnly: boolean
  gate: AuthGate
  fullPath: string
}

/**
 * Decide para onde redirecionar. Retorna undefined quando a navegação pode seguir.
 * Não lança erro: decisão pura, testada em guard.test.ts.
 */
export function resolveAuthRedirect(input: GuardInput): string | undefined {
  if (input.gate === 'unavailable' || input.gate === 'loading') return undefined
  if (input.requiresAuth && input.gate === 'signed-out') {
    return `/entrar?redirect=${encodeURIComponent(safeInternalPath(input.fullPath))}`
  }
  if (input.guestOnly && input.gate === 'signed-in') return '/hoje'
  return undefined
}

/**
 * Aceita apenas caminhos internos (evita redirecionamento aberto para outros domínios).
 */
export function safeInternalPath(candidate: string | null | undefined): string {
  if (
    !candidate ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\')
  ) {
    return '/hoje'
  }
  return candidate
}
