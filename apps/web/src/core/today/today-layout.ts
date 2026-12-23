import type { TodayLayout, TodayWidgetId, TodayWidth } from '@lifeos/contracts'

// Tipos e padrões vêm do contrato: a disposição é guardada na conta (ADR-036).
export {
  DEFAULT_TODAY_LAYOUT,
  DEFAULT_TODAY_WIDTH,
  TODAY_WIDGET_IDS,
  type TodayLayout,
  type TodayLayoutItem,
  type TodayWidgetId,
  type TodayWidth,
} from '@lifeos/contracts'

export const TODAY_WIDGET_LABEL: Record<TodayWidgetId, string> = {
  atrasadas: 'Atrasadas',
  hoje: 'Para hoje',
  caixa: 'Caixa de entrada',
  projetos: 'Projetos em andamento',
  musica: 'Música',
  urgentes: 'Atrasadas e para hoje',
  habitos: 'Hábitos de hoje',
  despesas: 'Despesas do mês',
  folgas: 'Quem está de folga',
  preferencias: 'Preferências ativas',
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

export function setWidgetWidth(
  layout: TodayLayout,
  id: TodayWidgetId,
  width: TodayWidth,
): TodayLayout {
  return layout.map((item) => (item.id === id ? { ...item, width } : item))
}
