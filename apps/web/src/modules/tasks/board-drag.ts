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
}

interface BoardDragOptions {
  columns: () => BoardColumn[]
  enabled: () => boolean
  onDrop: (taskId: string, status: TaskStatus) => void
}

export function useBoardDrag(options: BoardDragOptions) {
  const state = ref<BoardDrag | null>(null)

  function begin(taskId: string, from: TaskStatus, mode: DragMode): void {
    if (!options.enabled()) return
    state.value = { taskId, from, over: from, mode }
  }

  function step(delta: -1 | 1): void {
    const drag = state.value
    if (!drag || drag.mode !== 'keyboard') return
    state.value = { ...drag, over: adjacentVisible(options.columns(), drag.over, delta) }
  }

  function pointerMove(event: PointerEvent): void {
    const drag = state.value
    if (!drag || drag.mode !== 'pointer') return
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
