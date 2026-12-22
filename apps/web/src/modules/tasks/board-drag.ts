import { ref } from 'vue'
import type { BoardColumn, TaskStatus } from '@lifeos/contracts'
import { adjacentVisible } from '@/core/work/board-columns'
import type { CardPlace } from '@/core/work/work.logic'

/**
 * Arrastar cartão entre colunas e dentro delas (ADR-061, ADR-094). Ponteiro (mouse e toque) escolhe o
 * lugar pelo ponto da tela; teclado usa Espaço para pegar, setas para andar, Espaço para soltar e Esc.
 * O cartão só muda de lugar depois da gravação: se ela falhar, ele continua onde estava.
 */
export type DragMode = 'pointer' | 'keyboard'

export interface BoardDrag {
  taskId: string
  from: TaskStatus
  over: TaskStatus
  /** Lugar entre os outros cartões da coluna de destino, sem contar o arrastado. */
  index: number
  fromIndex: number
  mode: DragMode
  /** Onde o ponteiro foi pressionado. Nulo no teclado. */
  origin: Point | null
  /** Falso enquanto o cartão só está seguro; verdadeiro depois do primeiro movimento (ADR-079). */
  moving: boolean
  /** Solto e ainda gravando: a prévia do destino continua na tela. */
  saving: boolean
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
  /** Ids dos cartões visíveis de uma coluna, na ordem da tela. */
  cards: (status: TaskStatus) => string[]
  onDrop: (taskId: string, status: TaskStatus, place: CardPlace, mode: DragMode) => Promise<void>
}

/** Faixa junto às bordas da tela em que o arraste rola a página, e o passo por quadro. */
const SCROLL_EDGE_PX = 96
const SCROLL_STEP_PX = 10

export function useBoardDrag(options: BoardDragOptions) {
  const state = ref<BoardDrag | null>(null)
  let pointer: Point | null = null
  let frame = 0

  const othersIn = (status: TaskStatus, taskId: string) =>
    options.cards(status).filter((id) => id !== taskId)

  /** O arraste em andamento, ou nulo quando já foi solto. */
  function active(mode: DragMode): BoardDrag | null {
    const drag = state.value
    return drag && drag.mode === mode && !drag.saving ? drag : null
  }

  function begin(taskId: string, from: TaskStatus, mode: DragMode, origin?: Point): void {
    if (!options.enabled() || state.value?.saving) return
    const fromIndex = options.cards(from).indexOf(taskId)
    // No teclado o cartão levanta na hora; com ponteiro, só depois de sair do lugar.
    state.value = {
      taskId,
      from,
      over: from,
      index: fromIndex,
      fromIndex,
      mode,
      origin: origin ?? null,
      moving: mode === 'keyboard',
      saving: false,
    }
  }

  /** Teclado: troca de coluna, mantendo a altura quando couber. */
  function step(delta: -1 | 1): void {
    const drag = active('keyboard')
    if (!drag) return
    const over = adjacentVisible(options.columns(), drag.over, delta)
    const last = othersIn(over, drag.taskId).length
    state.value = { ...drag, over, index: Math.min(drag.index, last) }
  }

  /** Teclado: sobe ou desce na coluna de destino. */
  function shift(delta: -1 | 1): void {
    const drag = active('keyboard')
    if (!drag) return
    const last = othersIn(drag.over, drag.taskId).length
    state.value = { ...drag, index: Math.max(0, Math.min(last, drag.index + delta)) }
  }

  function aim(point: Point): void {
    const drag = active('pointer')
    if (!drag) return
    const column = document
      .elementFromPoint(point.x, point.y)
      ?.closest<HTMLElement>('[data-status]')
    const status = column?.dataset.status as TaskStatus | undefined
    if (!column || !status || !options.columns().some((item) => item.status === status)) return
    const index = [...column.querySelectorAll<HTMLElement>('[data-cartao]')].filter((card) => {
      if (card.dataset.cartao === drag.taskId) return false
      const box = card.getBoundingClientRect()
      return box.top + box.height / 2 < point.y
    }).length
    if (status !== drag.over || index !== drag.index) state.value = { ...drag, over: status, index }
  }

  /** Rola enquanto o ponteiro estiver junto à borda: no celular as colunas ficam empilhadas. */
  function scrollAtEdge(): void {
    frame = 0
    if (!pointer || !active('pointer')?.moving) return
    const step =
      pointer.y < SCROLL_EDGE_PX
        ? -SCROLL_STEP_PX
        : pointer.y > window.innerHeight - SCROLL_EDGE_PX
          ? SCROLL_STEP_PX
          : 0
    if (step === 0) return
    window.scrollBy({ top: step, behavior: 'instant' })
    aim(pointer)
    frame = requestAnimationFrame(scrollAtEdge)
  }

  function pointerMove(event: PointerEvent): void {
    const drag = active('pointer')
    if (!drag) return
    pointer = { x: event.clientX, y: event.clientY }
    if (!drag.moving) {
      if (!drag.origin || !hasLifted(drag.origin, pointer)) return
      state.value = { ...drag, moving: true }
    }
    aim(pointer)
    if (frame === 0) frame = requestAnimationFrame(scrollAtEdge)
  }

  function stopScroll(): void {
    pointer = null
    cancelAnimationFrame(frame)
    frame = 0
  }

  /** Solta no destino, se ele mudou. Só vale para o modo que começou o arraste. */
  async function finish(mode: DragMode): Promise<void> {
    const drag = active(mode)
    if (!drag) return
    stopScroll()
    if (drag.over === drag.from && drag.index === drag.fromIndex) {
      state.value = null
      return
    }
    const others = othersIn(drag.over, drag.taskId)
    state.value = { ...drag, saving: true }
    try {
      await options.onDrop(
        drag.taskId,
        drag.over,
        { beforeId: others[drag.index] ?? null, afterId: others[drag.index - 1] ?? null },
        mode,
      )
    } finally {
      state.value = null
    }
  }

  function cancel(): void {
    if (state.value?.saving) return
    stopScroll()
    state.value = null
  }

  return { state, begin, step, shift, pointerMove, finish, cancel }
}
