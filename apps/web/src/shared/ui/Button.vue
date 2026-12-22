<script setup lang="ts">
import { ref, watch } from 'vue'
import { LoaderCircle } from 'lucide-vue-next'
import { buttonVariants, type ButtonVariants } from './button.variants'

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariants['variant']
    size?: ButtonVariants['size']
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    /** Operação em andamento: desabilita; o indicador só aparece no botão que foi acionado. */
    busy?: boolean
  }>(),
  { variant: 'default', size: 'md', type: 'button' },
)

// Vários botões dividem o mesmo `isBusy` do store. Enter num campo também gera clique no de envio.
const pressed = ref(false)
function press(): void {
  pressed.value = true
  // Depois do envio do formulário: se nada começou (ex.: campo inválido), esquece o clique.
  setTimeout(() => {
    if (!props.busy) pressed.value = false
  })
}
watch(
  () => props.busy,
  (busy) => {
    if (!busy) pressed.value = false
  },
)
</script>

<template>
  <button
    :type="type"
    :class="buttonVariants({ variant, size })"
    :disabled="disabled || busy"
    :aria-busy="(busy && pressed) || undefined"
    @click="press"
  >
    <LoaderCircle
      v-if="busy && pressed"
      aria-hidden="true"
      class="size-4 animate-spin motion-reduce:animate-none"
    />
    <slot />
  </button>
</template>
