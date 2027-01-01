<script setup lang="ts">
/**
 * Prévia do lugar em que o cartão vai cair (ADR-094). Fica sempre no lugar, com altura zero, e abre
 * com uma transição curta. Leitores de tela recebem o destino pelo aviso do arraste.
 */
defineProps<{ active: boolean }>()
</script>

<template>
  <div
    aria-hidden="true"
    :data-previa="active || undefined"
    class="grid scroll-mt-6 scroll-mb-12 md:scroll-mb-28 transition-[grid-template-rows] duration-150 ease-out motion-reduce:transition-none"
    :class="active ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
  >
    <div class="min-h-0 overflow-hidden" :class="active ? '' : 'invisible'">
      <p
        class="mb-2 rounded-md border-2 border-dashed border-ring px-2 py-1.5 text-xs font-medium text-foreground"
      >
        Soltar aqui
      </p>
    </div>
  </div>
</template>
