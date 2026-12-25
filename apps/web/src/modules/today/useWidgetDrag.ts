import { nextTick, onBeforeUnmount, shallowRef, type Ref } from 'vue'
import type { TodayWidgetId } from '@/core/today/today-layout'

/** Faixa junto às bordas da tela em que o arraste rola a página, e o passo por quadro. */
const SCROLL_EDGE_PX = 96
const SCROLL_STEP_PX = 10

interface WidgetDrag {
  id: TodayWidgetId
  /** Ordem dos cartões na tela enquanto o dedo não solta. */
  order: TodayWidgetId[]
  /** Quanto o cartão sai do lugar dele para acompanhar o ponteiro. */
  x: number
  y: number
}

interface WidgetDragOptions {
  /** A grade, com `position: relative`; os cartões são filhos diretos com `data-bloco`. */
  grid: Readonly<Ref<HTMLElement | null>>
  ids: () => TodayWidgetId[]
  onDrop: (id: TodayWidgetId, index: number) => void
}

/**
 * Arrastar um cartão do Hoje pela alça, com mouse ou toque (ADR-134). A ordem muda só no CSS até
 * soltar: mover o elemento no DOM no meio do gesto cancelaria a captura do ponteiro. Teclado usa os
 * botões do cartão.
 */
export function useWidgetDrag({ grid, ids, onDrop }: WidgetDragOptions) {
  const state = shallowRef<WidgetDrag | null>(null)
  let pointerId = 0
  let pointer = { x: 0, y: 0 }
  let grab = { x: 0, y: 0 }
  /** Cartão já atendido: a ordem só muda de novo quando o ponteiro entra em outro. */
  let over: TodayWidgetId | null = null
  let frame = 0

  const cards = () => [
    ...(grid.value?.querySelectorAll<HTMLElement>(':scope > [data-bloco]') ?? []),
  ]

  /** Usa a posição na grade, e não a da tela, para não contar o deslocamento do arrastado. */
  function cardAt(x: number, y: number, except: TodayWidgetId): TodayWidgetId | null {
    const hit = cards().find(
      (card) =>
        card.dataset.bloco !== except &&
        x >= card.offsetLeft &&
        x < card.offsetLeft + card.offsetWidth &&
        y >= card.offsetTop &&
        y < card.offsetTop + card.offsetHeight,
    )
    return (hit?.dataset.bloco as TodayWidgetId | undefined) ?? null
  }

  async function follow(): Promise<void> {
    const drag = state.value
    if (!drag || !grid.value) return
    const box = grid.value.getBoundingClientRect()
    const x = pointer.x - box.left
    const y = pointer.y - box.top
    const target = cardAt(x, y, drag.id)
    if (target && target !== over) {
      const order = drag.order.filter((id) => id !== drag.id)
      order.splice(drag.order.indexOf(target), 0, drag.id)
      state.value = { ...drag, order }
      over = target
      await nextTick()
      // Cartões de larguras diferentes podem deixar outro sob o ponteiro: ele não conta como entrada.
      over = cardAt(x, y, drag.id)
    } else over = target
    const current = state.value
    const card = cards().find((item) => item.dataset.bloco === drag.id)
    if (!current || !card) return
    state.value = {
      ...current,
      x: x - grab.x - card.offsetLeft,
      y: y - grab.y - card.offsetTop,
    }
  }

  function scrollAtEdge(): void {
    frame = 0
    if (!state.value) return
    const step =
      pointer.y < SCROLL_EDGE_PX
        ? -SCROLL_STEP_PX
        : pointer.y > window.innerHeight - SCROLL_EDGE_PX
          ? SCROLL_STEP_PX
          : 0
    if (step === 0) return
    window.scrollBy({ top: step, behavior: 'instant' })
    void follow()
    frame = requestAnimationFrame(scrollAtEdge)
  }

  function onMove(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return
    pointer = { x: event.clientX, y: event.clientY }
    void follow()
    if (frame === 0) frame = requestAnimationFrame(scrollAtEdge)
  }

  function stop(): void {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKey)
    cancelAnimationFrame(frame)
    frame = 0
    state.value = null
  }

  function onUp(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return
    const drag = state.value
    stop()
    if (!drag) return
    const index = drag.order.indexOf(drag.id)
    if (index !== ids().indexOf(drag.id)) onDrop(drag.id, index)
  }

  function onCancel(event: PointerEvent): void {
    if (event.pointerId === pointerId) stop()
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') stop()
  }

  function begin(event: PointerEvent, id: TodayWidgetId): void {
    if (event.button !== 0 || state.value) return
    const box = cards()
      .find((card) => card.dataset.bloco === id)
      ?.getBoundingClientRect()
    if (!box) return
    pointerId = event.pointerId
    pointer = { x: event.clientX, y: event.clientY }
    grab = { x: pointer.x - box.left, y: pointer.y - box.top }
    over = null
    state.value = { id, order: ids(), x: 0, y: 0 }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey)
  }

  onBeforeUnmount(stop)

  return { state, begin }
}
