<script setup lang="ts">
import { ref } from 'vue'

/**
 * Campo que grava ao sair dele (LIFE-109). O texto digitado fica aqui até lá: com `:value` direto, o Vue
 * regrava o campo a cada redesenho da tela e apaga o que a pessoa digita.
 */
const props = defineProps<{
  value: string | number
  /** Se a gravação for recusada, o campo volta a mostrar `value`. */
  commit: (text: string) => unknown
}>()

const draft = ref<string | null>(null)
let saving = false

async function send(text: string): Promise<void> {
  saving = true
  try {
    await props.commit(text)
  } finally {
    saving = false
    // Digitado de novo durante a gravação: esse texto ainda não foi enviado.
    if (draft.value === text) draft.value = null
  }
}

/** Saiu sem mudar nada, como ao apagar o que digitou: volta a seguir o valor gravado. */
function leave(): void {
  if (!saving) draft.value = null
}
</script>

<template>
  <input
    :value="draft ?? value"
    @input="draft = ($event.target as HTMLInputElement).value"
    @change="send(($event.target as HTMLInputElement).value)"
    @blur="leave"
  />
</template>
