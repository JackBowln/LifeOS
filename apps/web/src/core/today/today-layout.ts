import { z } from 'zod'

/**
 * Blocos da tela Hoje, na ordem padrão. A disposição é guardada neste dispositivo
 * (localStorage), não na conta: não exige mudança nas regras do Firestore.
 */
export const TODAY_WIDGET_IDS = [
  'atrasadas',
  'hoje',
  'caixa',
  'projetos',
  'urgentes',
  'preferencias',
] as const

export type TodayWidgetId = (typeof TODAY_WIDGET_IDS)[number]

export const TODAY_WIDGET_LABEL: Record<TodayWidgetId, string> = {
  atrasadas: 'Atrasadas',
  hoje: 'Para hoje',
  caixa: 'Caixa de entrada',
  projetos: 'Projetos em andamento',
  urgentes: 'Atrasadas e para hoje',
  preferencias: 'Preferências ativas',
}

export interface TodayLayoutItem {
  id: TodayWidgetId
  visible: boolean
}

export type TodayLayout = TodayLayoutItem[]

export const TODAY_LAYOUT_STORAGE_KEY = 'lifeos.today-layout.v1'

export const DEFAULT_TODAY_LAYOUT: TodayLayout = TODAY_WIDGET_IDS.map((id) => ({
  id,
  visible: true,
}))

const ItemSchema = z.object({
  id: z.enum(TODAY_WIDGET_IDS),
  visible: z.boolean(),
})

/**
 * Lê a disposição salva. Entradas inválidas ou repetidas são descartadas e blocos
 * faltantes entram no fim, visíveis. Nunca lança erro para a interface.
 */
export function parseTodayLayout(raw: unknown): TodayLayout {
  if (!Array.isArray(raw)) return DEFAULT_TODAY_LAYOUT.map((item) => ({ ...item }))
  const seen = new Set<TodayWidgetId>()
  const layout: TodayLayout = []
  for (const entry of raw) {
    const parsed = ItemSchema.safeParse(entry)
    if (!parsed.success || seen.has(parsed.data.id)) continue
    seen.add(parsed.data.id)
    layout.push(parsed.data)
  }
  for (const id of TODAY_WIDGET_IDS) {
    if (!seen.has(id)) layout.push({ id, visible: true })
  }
  return layout
}

/** Troca o bloco com o vizinho (delta -1 sobe, +1 desce). Nas extremidades não faz nada. */
export function moveWidget(layout: TodayLayout, id: TodayWidgetId, delta: -1 | 1): TodayLayout {
  const index = layout.findIndex((item) => item.id === id)
  const target = index + delta
  if (index === -1 || target < 0 || target >= layout.length) return layout
  const next = [...layout]
  const current = next[index]
  const neighbour = next[target]
  if (!current || !neighbour) return layout
  next[index] = neighbour
  next[target] = current
  return next
}

export function setWidgetVisible(
  layout: TodayLayout,
  id: TodayWidgetId,
  visible: boolean,
): TodayLayout {
  return layout.map((item) => (item.id === id ? { ...item, visible } : item))
}

export function readTodayLayout(storage: Pick<Storage, 'getItem'> | undefined): TodayLayout {
  try {
    const raw = storage?.getItem(TODAY_LAYOUT_STORAGE_KEY)
    return parseTodayLayout(raw == null ? null : JSON.parse(raw))
  } catch {
    return parseTodayLayout(null)
  }
}

export function writeTodayLayout(
  storage: Pick<Storage, 'setItem'> | undefined,
  layout: TodayLayout,
): void {
  try {
    storage?.setItem(TODAY_LAYOUT_STORAGE_KEY, JSON.stringify(layout))
  } catch {
    // Armazenamento indisponível: a disposição vale só nesta sessão.
  }
}
