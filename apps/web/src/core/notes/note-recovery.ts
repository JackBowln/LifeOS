import type { NoteFields } from './note-draft'

/**
 * Cópia de recuperação de notas neste dispositivo (docs/PROMPT_EVOLUCAO_LIFEOS.md, seção 1). Guarda
 * o último texto digitado antes de chegar à conta. A chave inclui conta e espaço, então outra conta
 * nunca lê o rascunho. Se o navegador recusar o armazenamento, a tela segue sem a cópia.
 */

export interface RecoveredNote {
  fields: NoteFields
  savedAt: string
}

export type RecoveryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export interface RecoveredEntry extends RecoveredNote {
  noteKey: string
}

export interface RecoveryStore {
  read(noteKey: string): RecoveredNote | null
  /** Rascunhos desta conta e espaço. */
  list(): RecoveredEntry[]
  write(noteKey: string, fields: NoteFields, savedAt: string): void
  remove(noteKey: string): void
}

const PREFIX = 'lifeos.notas.rascunho.v1'

/** Navegadores podem bloquear o armazenamento; sem ele a tela segue sem cópia de recuperação. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Chaves de todos os espaços de uma conta: a política de saída usa isso, não a lista da tela. */
function keysOfUser(storage: RecoveryStorage | null, uid: string): string[] {
  if (!storage) return []
  const prefix = `${PREFIX}:${uid}/`
  const keys: string[] = []
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (key?.startsWith(prefix)) keys.push(key)
    }
  } catch {
    return []
  }
  return keys
}

/** Quantas cópias ainda não chegaram à conta, em todos os espaços da pessoa. */
export function countUnsavedDrafts(storage: RecoveryStorage | null, uid: string): number {
  return keysOfUser(storage, uid).length
}

/** Apaga as cópias da conta na saída. Não toca nas cópias de outras contas. */
export function clearUserDrafts(storage: RecoveryStorage | null, uid: string): void {
  if (!storage) return
  for (const key of keysOfUser(storage, uid)) {
    try {
      storage.removeItem(key)
    } catch {
      // Sem acesso ao armazenamento não há o que limpar.
    }
  }
}

function parseEntry(raw: string | null): RecoveredNote | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { fields?: unknown; savedAt?: unknown }
    if (!isFields(parsed.fields) || typeof parsed.savedAt !== 'string') return null
    return { fields: parsed.fields, savedAt: parsed.savedAt }
  } catch {
    return null
  }
}

function isFields(value: unknown): value is NoteFields {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate['title'] === 'string' &&
    typeof candidate['body'] === 'string' &&
    Array.isArray(candidate['tags']) &&
    candidate['tags'].every((tag) => typeof tag === 'string')
  )
}

/** scope identifica conta e espaço, por exemplo "uid/workspaceId". */
export function createRecoveryStore(storage: RecoveryStorage | null, scope: string): RecoveryStore {
  const keyOf = (noteKey: string) => `${PREFIX}:${scope}:${noteKey}`
  return {
    read(noteKey) {
      if (!storage) return null
      try {
        return parseEntry(storage.getItem(keyOf(noteKey)))
      } catch {
        return null
      }
    },
    list() {
      if (!storage) return []
      const found: RecoveredEntry[] = []
      const prefix = `${PREFIX}:${scope}:`
      try {
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i)
          if (!key || !key.startsWith(prefix)) continue
          const entry = parseEntry(storage.getItem(key))
          if (entry) found.push({ noteKey: key.slice(prefix.length), ...entry })
        }
      } catch {
        return found
      }
      return found
    },
    write(noteKey, fields, savedAt) {
      if (!storage) return
      try {
        storage.setItem(keyOf(noteKey), JSON.stringify({ fields, savedAt }))
      } catch {
        // Armazenamento cheio ou bloqueado: a gravação na conta continua valendo.
      }
    },
    remove(noteKey) {
      if (!storage) return
      try {
        storage.removeItem(keyOf(noteKey))
      } catch {
        // Nada a fazer: a cópia expira junto com o navegador.
      }
    },
  }
}
