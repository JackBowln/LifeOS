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
  github: 'GitHub',
}

/**
 * Põe o bloco na posição `index` entre os outros blocos visíveis, contada de zero. Os escondidos não
 * contam: mover um passo sempre muda algo na tela.
 */
export function placeWidget(layout: TodayLayout, id: TodayWidgetId, index: number): TodayLayout {
  const item = layout.find((entry) => entry.id === id)
  if (!item) return layout
  const rest = layout.filter((entry) => entry !== item)
  const next = rest.filter((entry) => entry.visible)[Math.max(0, index)]
  const at = next ? rest.indexOf(next) : rest.length
  return [...rest.slice(0, at), item, ...rest.slice(at)]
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
