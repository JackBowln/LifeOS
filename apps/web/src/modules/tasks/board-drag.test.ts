import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, type TaskStatus } from '@lifeos/contracts'
import { useBoardDrag } from './board-drag'

function setup() {
  const drops: Array<[string, TaskStatus]> = []
  const board = useBoardDrag({
    columns: () => DEFAULT_PREFERENCES.boardColumns,
    enabled: () => true,
    onDrop: (taskId, status) => drops.push([taskId, status]),
  })
  return { board, drops }
}

describe('arrastar no Kanban', () => {
  it('pelo teclado, troca a coluna com setas e solta na coluna escolhida', () => {
    const { board, drops } = setup()
    board.begin('t1', 'todo', 'keyboard')
    board.step(1)
    board.step(1)
    expect(board.state.value?.over).toBe('doing')
    board.finish('keyboard')
    expect(drops).toEqual([['t1', 'doing']])
    expect(board.state.value).toBeNull()
  })

  it('soltar onde começou não grava nada, e esc cancela', () => {
    const { board, drops } = setup()
    board.begin('t1', 'todo', 'keyboard')
    board.finish('keyboard')
    board.begin('t1', 'todo', 'keyboard')
    board.step(1)
    board.cancel()
    expect(drops).toEqual([])
    expect(board.state.value).toBeNull()
  })

  it('um modo não solta o arraste do outro', () => {
    const { board, drops } = setup()
    board.begin('t1', 'todo', 'pointer')
    board.step(1)
    board.finish('keyboard')
    expect(drops).toEqual([])
    expect(board.state.value?.taskId).toBe('t1')
  })

  it('não começa quando o quadro não pode ser alterado', () => {
    const board = useBoardDrag({
      columns: () => DEFAULT_PREFERENCES.boardColumns,
      enabled: () => false,
      onDrop: () => {
        throw new Error('não deveria soltar')
      },
    })
    board.begin('t1', 'todo', 'keyboard')
    expect(board.state.value).toBeNull()
  })
})
