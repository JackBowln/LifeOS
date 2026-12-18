import type { BoardColor, BoardColumn, TaskStatus } from '@lifeos/contracts'
import { STATUS_LABEL } from './work.logic'

// Colunas são guardadas na conta (ADR-060). Aqui só a apresentação muda; o estado canônico não.
export { BOARD_COLORS, type BoardColor, type BoardColumn } from '@lifeos/contracts'

export const BOARD_COLOR_LABEL: Record<BoardColor, string> = {
  neutral: 'Cinza',
  info: 'Azul',
  success: 'Verde',
  warning: 'Âmbar',
  danger: 'Vermelho',
  primary: 'Destaque',
}

/** Nome exibido no quadro: o nome próprio da coluna ou o nome padrão do estado. */
export function columnTitle(column: BoardColumn): string {
  return column.name ?? STATUS_LABEL[column.status]
}

export function visibleColumns(columns: BoardColumn[]): BoardColumn[] {
  return columns.filter((column) => !column.hidden)
}

/** Troca a coluna com a vizinha (delta -1 sobe, +1 desce). Nas extremidades não faz nada. */
export function moveColumn(
  columns: BoardColumn[],
  status: TaskStatus,
  delta: -1 | 1,
): BoardColumn[] {
  const index = columns.findIndex((column) => column.status === status)
  const target = index + delta
  if (index === -1 || target < 0 || target >= columns.length) return columns
  const next = [...columns]
  const current = next[index]
  const neighbour = next[target]
  if (!current || !neighbour) return columns
  next[index] = neighbour
  next[target] = current
  return next
}

export function setColumn(
  columns: BoardColumn[],
  status: TaskStatus,
  patch: Partial<Omit<BoardColumn, 'status'>>,
): BoardColumn[] {
  return columns.map((column) => (column.status === status ? { ...column, ...patch } : column))
}

/** Ocultar a última coluna visível deixaria o quadro sem colunas: não é permitido. */
export function canHideColumn(columns: BoardColumn[]): boolean {
  return visibleColumns(columns).length > 1
}

/** Limite de trabalho em andamento: avisa quando passa do limite, sem bloquear a movimentação. */
export function overWipLimit(count: number, limit: number | null): boolean {
  return limit !== null && count > limit
}

/** Próxima coluna visível na direção (-1 esquerda, +1 direita). Nas extremidades, fica onde está. */
export function adjacentVisible(
  columns: BoardColumn[],
  status: TaskStatus,
  delta: -1 | 1,
): TaskStatus {
  const order = visibleColumns(columns).map((column) => column.status)
  const index = order.indexOf(status)
  if (index === -1) return status
  return order[Math.min(order.length - 1, Math.max(0, index + delta))] ?? status
}
