<script setup lang="ts">
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import PaletteSearch from './PaletteSearch.vue'

const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="motion-overlay fixed inset-0 z-50 bg-black/40" />
      <DialogContent
        class="motion-dialog fixed top-[12dvh] left-1/2 z-50 flex max-h-[70dvh] w-[min(92vw,38rem)] -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
      >
        <DialogTitle class="sr-only">Buscar ou executar ação</DialogTitle>
        <DialogDescription class="sr-only">
          Digite para buscar módulos, ações, notas, tarefas, arquivos, documentos e itens. Use as
          setas para escolher e Enter para abrir.
        </DialogDescription>

        <PaletteSearch @close="open = false" />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
