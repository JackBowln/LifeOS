import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PREFERENCES } from '@lifeos/contracts'
import { hasLifted, LIFT_DISTANCE_PX, useBoardDrag } from './board-drag'

describe('cartão do Kanban levanta ao arrastar (ADR-079)', () => {
  const origin = { x: 100, y: 100 }

  it('um toque parado ou com tremor de poucos pixels não levanta o cartão', () => {
    expect(hasLifted(origin, { x: 100, y: 100 })).toBe(false)
    expect(hasLifted(origin, { x: 103, y: 102 })).toBe(false)
  })

  it('a partir do limite, o movimento conta como arrasto', () => {
    expect(hasLifted(origin, { x: 100 + LIFT_DISTANCE_PX, y: 100 })).toBe(true)
    expect(hasLifted(origin, { x: 80, y: 80 })).toBe(true)
  })
})

describe('reordenar pelo teclado (ADR-094)', () => {
  const CARDS: Record<string, string[]> = { todo: ['a', 'b', 'c'], planned: ['x'] }
  function setup(onDrop = vi.fn(async () => undefined)) {
    const board = useBoardDrag({
      columns: () => DEFAULT_PREFERENCES.boardColumns,
      cards: (status) => CARDS[status] ?? [],
      enabled: () => true,
      onDrop,
    })
    return { board, onDrop }
  }

  it('desce na coluna, para no fim e informa os vizinhos', async () => {
    const { board, onDrop } = setup()
    board.begin('a', 'todo', 'keyboard')
    for (let press = 0; press < 5; press += 1) board.shift(1)
    await board.finish('keyboard')
    expect(onDrop).toHaveBeenCalledWith('a', 'todo', { beforeId: null, afterId: 'c' }, 'keyboard')
  })

  it('em outra coluna, a posição cabe no número de cartões dela', async () => {
    const { board, onDrop } = setup()
    board.begin('c', 'todo', 'keyboard')
    board.step(1)
    await board.finish('keyboard')
    expect(onDrop).toHaveBeenCalledWith(
      'c',
      'planned',
      { beforeId: null, afterId: 'x' },
      'keyboard',
    )
  })

  it('soltar no mesmo lugar não grava nada', async () => {
    const { board, onDrop } = setup()
    board.begin('b', 'todo', 'keyboard')
    board.shift(1)
    board.shift(-1)
    await board.finish('keyboard')
    expect(onDrop).not.toHaveBeenCalled()
    expect(board.state.value).toBeNull()
  })

  it('a prévia fica até a gravação terminar, e Esc não a cancela no meio', async () => {
    let release = () => {}
    const { board } = setup(
      vi.fn(
        () =>
          new Promise<undefined>((resolve) => {
            release = () => resolve(undefined)
          }),
      ),
    )
    board.begin('a', 'todo', 'keyboard')
    board.shift(1)
    const done = board.finish('keyboard')
    board.cancel()
    expect(board.state.value?.saving).toBe(true)
    release()
    await done
    expect(board.state.value).toBeNull()
  })
})
