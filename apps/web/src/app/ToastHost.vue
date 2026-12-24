<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, useTemplateRef, watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useToastStore } from '@/core/ui/toast.store'
import Button from '@/shared/ui/Button.vue'

/** Desenha o aviso curto (ADR-132): acima da barra no celular, canto inferior no computador. */
const toast = useToastStore()
const auth = useAuthStore()
const spaces = useSpacesStore()
const box = useTemplateRef<HTMLElement>('box')

// Outra conta ou outro espaço: o Desfazer não pode agir lá, nem o nome do registro aparecer.
// Só ao trocar: a primeira leitura do espaço chega depois da tela e não invalida nada.
watch([() => auth.user?.uid, () => spaces.activeSpace?.id], (_now, before) => {
  if (before.every(Boolean)) toast.dismiss()
})

let byKeyboard = false
const onKey = () => (byKeyboard = true)
const onPointer = () => (byKeyboard = false)
onMounted(() => {
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('pointerdown', onPointer, true)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('pointerdown', onPointer, true)
})

/** Excluir remove o botão que tinha o foco. Para quem usa teclado, ele continua no Desfazer. */
watch(
  () => toast.current,
  async (current, previous) => {
    const hadFocus = previous && box.value?.contains(document.activeElement)
    await nextTick()
    if (document.activeElement !== document.body) return
    if (current?.undo && byKeyboard) box.value?.querySelector('button')?.focus()
    else if (hadFocus) document.getElementById('conteudo')?.focus({ preventScroll: true })
  },
)
</script>

<template>
  <!-- Fica sempre na página: leitores de tela só anunciam o que muda em uma região que já existia. -->
  <div
    aria-live="polite"
    class="pointer-events-none fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex justify-center md:right-6 md:bottom-6 md:left-auto"
  >
    <div
      v-if="toast.current"
      ref="box"
      data-testid="aviso"
      class="pointer-events-auto flex max-w-md min-w-0 items-center gap-3 rounded-xl border border-border bg-popover py-2 pr-2 pl-4 text-sm text-popover-foreground shadow-lg"
      @mouseenter="toast.pause()"
      @mouseleave="toast.resume()"
      @focusin="toast.pause()"
      @focusout="toast.resume()"
    >
      <p
        class="min-w-0 flex-1 py-1.5 pr-2 break-words"
        :class="toast.current.failed ? 'text-destructive' : ''"
      >
        {{ toast.current.text }}
      </p>
      <Button v-if="toast.current.undo" variant="outline" size="sm" @click="toast.undo()">
        Desfazer
      </Button>
    </div>
  </div>
</template>
