import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, type BoardColumn } from '@lifeos/contracts'
import {
  adjacentVisible,
  canHideColumn,
  columnTitle,
  moveColumn,
  overWipLimit,
  setColumn,
  visibleColumns,
} from './board-columns'

const COLUMNS = DEFAULT_PREFERENCES.boardColumns
const ids = (columns: BoardColumn[]) => columns.map((column) => column.status)

describe('colunas do Kanban', () => {
  it('sobe e desce uma coluna e não faz nada nas extremidades', () => {
    expect(ids(moveColumn(COLUMNS, 'doing', -1))).toEqual([
      'todo',
      'doing',
      'planned',
      'waiting',
      'done',
    ])
    expect(moveColumn(COLUMNS, 'todo', -1)).toBe(COLUMNS)
    expect(moveColumn(COLUMNS, 'done', 1)).toBe(COLUMNS)
  })

  it('muda nome, cor, ocultação e limite sem alterar as outras colunas', () => {
    const next = setColumn(COLUMNS, 'doing', { name: 'Em curso', color: 'info', wipLimit: 2 })
    expect(next.find((column) => column.status === 'doing')).toMatchObject({
      name: 'Em curso',
      color: 'info',
      wipLimit: 2,
    })
    expect(next.filter((column) => column.status !== 'doing')).toEqual(
      COLUMNS.filter((column) => column.status !== 'doing'),
    )
  })

  it('o título usa o nome próprio ou o nome padrão do estado', () => {
    expect(columnTitle(COLUMNS[2]!)).toBe('Em andamento')
    expect(columnTitle({ ...COLUMNS[2]!, name: 'Em curso' })).toBe('Em curso')
  })

  it('não permite ocultar a última coluna visível', () => {
    const oneLeft = COLUMNS.map((column) => ({ ...column, hidden: column.status !== 'done' }))
    expect(canHideColumn(COLUMNS)).toBe(true)
    expect(canHideColumn(oneLeft)).toBe(false)
    expect(visibleColumns(oneLeft).map((column) => column.status)).toEqual(['done'])
  })

  it('limite de trabalho em andamento só acusa quando passa do limite', () => {
    expect(overWipLimit(3, null)).toBe(false)
    expect(overWipLimit(2, 2)).toBe(false)
    expect(overWipLimit(3, 2)).toBe(true)
  })

  it('vai para a coluna visível vizinha, pulando as ocultas, e para nas extremidades', () => {
    const hiddenPlanned = COLUMNS.map((column) =>
      column.status === 'planned' ? { ...column, hidden: true } : column,
    )
    expect(adjacentVisible(hiddenPlanned, 'todo', 1)).toBe('doing')
    expect(adjacentVisible(hiddenPlanned, 'doing', -1)).toBe('todo')
    expect(adjacentVisible(COLUMNS, 'todo', -1)).toBe('todo')
    expect(adjacentVisible(COLUMNS, 'done', 1)).toBe('done')
  })
})
