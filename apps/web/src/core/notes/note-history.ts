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
