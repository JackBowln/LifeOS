<script setup lang="ts">
import { shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from 'reka-ui'
import { useConfirmStore, type ConfirmRequest } from '@/core/ui/confirm.store'
import Button from '@/shared/ui/Button.vue'

/** Desenha o pedido de confirmação (ADR-132). O foco começa em Cancelar e Esc recusa. */
const confirm = useConfirmStore()
const route = useRoute()

// O texto continua na tela enquanto o diálogo some.
const shown = shallowRef<ConfirmRequest | null>(null)
watch(
  () => confirm.current,
  (request) => {
    if (request) shown.value = request
  },
)
// Mudou de tela sem responder: a pergunta não vale mais.
watch(
  () => route.path,
  () => confirm.answer(false),
)
</script>

<template>
  <AlertDialogRoot
    :open="confirm.current !== null"
    @update:open="(open) => !open && confirm.answer(false)"
  >
    <AlertDialogPortal>
      <AlertDialogOverlay class="motion-overlay fixed inset-0 z-60 bg-black/50" />
      <AlertDialogContent
        class="motion-dialog fixed inset-x-0 top-1/2 z-60 mx-auto max-h-[85dvh] w-[min(92vw,26rem)] -translate-y-1/2 space-y-3 overflow-y-auto rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-xl"
      >
        <AlertDialogTitle class="text-base font-semibold break-words">
          {{ shown?.title }}
        </AlertDialogTitle>
        <AlertDialogDescription class="text-sm break-words text-muted-foreground">
          {{ shown?.text }}
        </AlertDialogDescription>
        <div class="flex flex-wrap justify-end gap-2 pt-2">
          <AlertDialogCancel as-child>
            <Button variant="outline">Cancelar</Button>
          </AlertDialogCancel>
          <Button
            :variant="shown?.destructive ? 'destructive' : 'default'"
            @click="confirm.answer(true)"
          >
            {{ shown?.action }}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
