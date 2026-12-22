/**
 * Aparência dos cartões do Kanban (ADR-078): densidade e quais campos aparecem. Fica no aparelho
 * (localStorage), não na conta: é uma escolha de tela, e um dado inválido volta ao padrão.
 */
export type CardDensity = 'comfortable' | 'compact'

export const CARD_FIELD_KEYS = [
  'cover',
  'labels',
  'priority',
  'project',
  'due',
  'recurrence',
  'progress',
] as const
export type CardFieldKey = (typeof CARD_FIELD_KEYS)[number]

export interface CardPrefs {
  density: CardDensity
  fields: Record<CardFieldKey, boolean>
}

export const CARD_PREFS_KEY = 'lifeos.kanbanCards.v1'

export const DEFAULT_CARD_PREFS: CardPrefs = {
  density: 'comfortable',
  fields: {
    cover: true,
    labels: true,
    priority: true,
    project: true,
    due: true,
    recurrence: true,
    progress: true,
  },
}

/** Lê o que foi salvo. Texto inválido, valores desconhecidos ou ausentes voltam ao padrão. */
export function parseCardPrefs(raw: string | null): CardPrefs {
  if (raw === null) return structuredClone(DEFAULT_CARD_PREFS)
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return structuredClone(DEFAULT_CARD_PREFS)
  }
  if (!value || typeof value !== 'object') return structuredClone(DEFAULT_CARD_PREFS)
  const record = value as { density?: unknown; fields?: unknown }
  const fields = { ...DEFAULT_CARD_PREFS.fields }
  if (record.fields && typeof record.fields === 'object') {
    for (const key of CARD_FIELD_KEYS) {
      const flag = (record.fields as Record<string, unknown>)[key]
      if (typeof flag === 'boolean') fields[key] = flag
    }
  }
  return {
    density: record.density === 'compact' ? 'compact' : 'comfortable',
    fields,
  }
}
