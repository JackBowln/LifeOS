/** O salvamento é automático: guardar toda gravação encheria o histórico de versões quase iguais. */
export const NOTE_HISTORY_WINDOW_MS = 10 * 60 * 1000

const windowOf = (instant: string): number =>
  Math.floor(Date.parse(instant) / NOTE_HISTORY_WINDOW_MS)

/**
 * A versão gravada vai para o histórico antes de ser trocada quando foi a última de uma janela de
 * 10 minutos ou quando é de outra pessoa.
 */
export function keepsVersion(
  current: { updatedAt: string; updatedBy: string },
  uid: string,
  now: string,
): boolean {
  return current.updatedBy !== uid || windowOf(current.updatedAt) !== windowOf(now)
}

/**
 * O que vai para o histórico, ou nulo quando não precisa. Escolhe os campos sem validar: uma nota antiga
 * fora do contrato ainda pode ser corrigida.
 */
export function noteHistoryEntry(
  stored: Record<string, unknown>,
  uid: string,
  now: string,
  always: boolean,
): Record<string, unknown> | null {
  const { version, title, body, tags, updatedBy, updatedAt } = stored
  const current = { updatedAt: String(updatedAt), updatedBy: String(updatedBy) }
  return always || keepsVersion(current, uid, now)
    ? { version, title, body, tags, updatedBy, updatedAt }
    : null
}
