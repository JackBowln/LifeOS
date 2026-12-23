import { clearIndexedDbPersistence, terminate, type Firestore } from 'firebase/firestore'
import { browserStorage } from '@/core/notes/note-recovery'

/**
 * Cópia dos dados neste aparelho, para abrir o app sem conexão (ADR-113). Desligada por padrão, porque
 * guarda também finanças e documentos. Vale para uma conta e acaba quando ela sai.
 */
const OWNER_KEY = 'lifeos.copia.v1'
const WIPE_KEY = 'lifeos.copia.apagar.v1'

export function deviceCopyOwner(): string | null {
  try {
    return browserStorage()?.getItem(OWNER_KEY) ?? null
  } catch {
    return null
  }
}

/** Só vale a partir da próxima abertura: o Firestore não troca de cache depois de iniciado. */
export function enableDeviceCopy(uid: string): void {
  browserStorage()?.setItem(OWNER_KEY, uid)
}

/** Encerra o Firestore e apaga a cópia. Depois disto a página precisa ser recarregada. */
export async function wipeDeviceCopy(db: Firestore): Promise<void> {
  const storage = browserStorage()
  storage?.setItem(WIPE_KEY, '1')
  storage?.removeItem(OWNER_KEY)
  await terminate(db)
  await clearIndexedDbPersistence(db)
  storage?.removeItem(WIPE_KEY)
}

/** Termina uma limpeza interrompida. Chamar antes do primeiro uso do Firestore. */
export async function finishPendingWipe(db: Firestore): Promise<void> {
  const storage = browserStorage()
  if (!storage?.getItem(WIPE_KEY)) return
  await clearIndexedDbPersistence(db)
  storage.removeItem(WIPE_KEY)
}
