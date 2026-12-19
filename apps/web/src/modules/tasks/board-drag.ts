import { ref } from 'vue'
import type { BoardColumn, TaskStatus } from '@lifeos/contracts'
import { adjacentVisible } from '@/core/work/board-columns'

/**
 * Arrastar cartão entre colunas do Kanban (ADR-061). Ponteiro (mouse e toque) escolhe a coluna pelo
 * ponto da tela; teclado usa Espaço para pegar, setas para trocar de coluna, Espaço para soltar e Esc.
 * Nada é desenhado antes da gravação: se ela falhar, o cartão continua na coluna original.
 */
export type DragMode = 'pointer' | 'keyboard'

export interface BoardDrag {
  taskId: string
  from: TaskStatus
  over: TaskStatus
  mode: DragMode
  /** Onde o ponteiro foi pressionado. Nulo no teclado. */
  origin: Point | null
  /** Falso enquanto o cartão só está seguro; verdadeiro depois do primeiro movimento (ADR-079). */
  moving: boolean
}

export interface Point {
  x: number
  y: number
}

/** Distância mínima do ponteiro para o cartão levantar. Evita que um toque pareça arrasto. */
export const LIFT_DISTANCE_PX = 6

export function hasLifted(origin: Point, point: Point): boolean {
  return Math.hypot(point.x - origin.x, point.y - origin.y) >= LIFT_DISTANCE_PX
}

interface BoardDragOptions {
  columns: () => BoardColumn[]
  enabled: () => boolean
  onDrop: (taskId: string, status: TaskStatus) => void
}

export function useBoardDrag(options: BoardDragOptions) {
  const state = ref<BoardDrag | null>(null)

  function begin(taskId: string, from: TaskStatus, mode: DragMode, origin?: Point): void {
    if (!options.enabled()) return
    // No teclado o cartão levanta na hora; com ponteiro, só depois de sair do lugar.
    state.value = {
      taskId,
      from,
      over: from,
      mode,
      origin: origin ?? null,
      moving: mode === 'keyboard',
    }
  }

  function step(delta: -1 | 1): void {
    const drag = state.value
    if (!drag || drag.mode !== 'keyboard') return
    state.value = { ...drag, over: adjacentVisible(options.columns(), drag.over, delta) }
  }

  function pointerMove(event: PointerEvent): void {
    let drag = state.value
    if (!drag || drag.mode !== 'pointer') return
    if (!drag.moving) {
      if (!drag.origin || !hasLifted(drag.origin, { x: event.clientX, y: event.clientY })) return
      drag = { ...drag, moving: true }
      state.value = drag
    }
    const column = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-status]')
    const status = column?.dataset.status as TaskStatus | undefined
    if (!status || status === drag.over) return
    if (!options.columns().some((item) => item.status === status)) return
    state.value = { ...drag, over: status }
  }

  /** Solta no destino, se ele mudou. Só vale para o modo que começou o arraste. */
  function finish(mode: DragMode): void {
    const drag = state.value
    if (!drag || drag.mode !== mode) return
    state.value = null
    if (drag.over !== drag.from) options.onDrop(drag.taskId, drag.over)
  }

  function cancel(): void {
    state.value = null
  }

  return { state, begin, step, pointerMove, finish, cancel }
}
