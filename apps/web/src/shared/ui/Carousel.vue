<script setup lang="ts">
import { onBeforeUnmount, onMounted, onUpdated, ref, useTemplateRef } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import Button from './Button.vue'

/**
 * Faixa que desliza para o lado, com a rolagem do próprio navegador (ADR-134). Os itens são `<li>`
 * no slot. Com cursor, ganha botões; nunca avança sozinha.
 */
defineProps<{ label: string }>()
defineSlots<{ default(): unknown }>()

const track = useTemplateRef<HTMLUListElement>('track')
const atStart = ref(true)
const atEnd = ref(true)

function measure(): void {
  const el = track.value
  if (!el) return
  atStart.value = el.scrollLeft <= 1
  atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
}

function slide(direction: -1 | 1): void {
  track.value?.scrollBy({ left: direction * track.value.clientWidth })
}

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(track.value!)
  measure()
})
onUpdated(measure)
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div class="@container min-w-0">
    <!-- Rola também pelas setas do teclado; o contorno de foco fica para dentro porque a faixa corta.
      `relative`: sem ele, o texto só para leitor de tela escaparia da faixa e alargaria a página. -->
    <ul
      ref="track"
      :aria-label="label"
      :tabindex="atStart && atEnd ? undefined : 0"
      class="relative flex snap-x snap-mandatory [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain focus-visible:-outline-offset-2 motion-safe:scroll-smooth [&>li]:shrink-0 [&>li]:snap-start"
      @scroll.passive="measure"
    >
      <slot />
    </ul>
    <!-- Na ponta o botão continua focável: desabilitado, o navegador perderia o foco. -->
    <div v-if="!(atStart && atEnd)" class="mt-2 hidden justify-end gap-1 pointer-fine:flex">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Anterior"
        :aria-disabled="atStart"
        class="aria-disabled:opacity-50"
        @click="slide(-1)"
      >
        <ChevronLeft class="size-4" aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Próximo"
        :aria-disabled="atEnd"
        class="aria-disabled:opacity-50"
        @click="slide(1)"
      >
        <ChevronRight class="size-4" aria-hidden="true" />
      </Button>
    </div>
  </div>
</template>
