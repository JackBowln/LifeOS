import { FieldValue } from 'firebase/firestore'
import { isOnline, isUnreachable } from './network'
import { outbox, type NewWrite } from './outbox'

/** Separa os campos a retirar: o marcador do Firestore não pode ser guardado como texto. */
export function splitRemoved(
  fields: Record<string, unknown>,
): Pick<NewWrite, 'changes' | 'removed'> {
  const entries = Object.entries(fields)
  return {
    changes: Object.fromEntries(entries.filter(([, value]) => !(value instanceof FieldValue))),
    removed: entries.filter(([, value]) => value instanceof FieldValue).map(([key]) => key),
  }
}

/**
 * Grava direto na conta ou, sem conexão, na fila. Registro que já espera envio também vai para a fila,
 * para as alterações chegarem na ordem. Devolve verdadeiro quando foi para a fila.
 */
export async function writeOrQueue(
  writes: NewWrite[],
  direct: () => Promise<unknown>,
): Promise<boolean> {
  const waiting = writes.some(({ path, id }) => outbox.find(path, id)?.status === 'pending')
  if (isOnline.value && !waiting) {
    try {
      await direct()
      return false
    } catch (cause) {
      if (!isUnreachable(cause)) throw cause
    }
  }
  for (const write of writes) outbox.put(write)
  return true
}
