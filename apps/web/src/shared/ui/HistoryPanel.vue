<script setup lang="ts" generic="T extends { version: number }">
import { ref, shallowRef } from 'vue'
import Button from './Button.vue'

/**
 * Histórico de versões de um registro. Carrega ao abrir e de novo após restaurar.
 * Quem usa informa como carregar, descrever e restaurar cada versão.
 */
const props = defineProps<{
  title: string
  load: () => Promise<T[] | null>
  describe: (entry: T) => string
  /** Sem ela, o histórico é só para leitura. */
  restore?: (entry: T) => Promise<boolean>
  disabled?: boolean
}>()

type State = 'idle' | 'loading' | 'ready' | 'error'
const state = ref<State>('idle')
const entries = shallowRef<T[]>([])

async function reload(): Promise<void> {
  state.value = 'loading'
  const result = await props.load()
  if (result === null) {
    state.value = 'error'
    return
  }
  entries.value = result
  state.value = 'ready'
}

function onToggle(event: Event): void {
  if ((event.target as HTMLDetailsElement).open) void reload()
}

async function restoreEntry(entry: T): Promise<void> {
  if (await props.restore?.(entry)) await reload()
}
</script>

<template>
  <details class="text-xs" @toggle="onToggle">
    <summary class="cursor-pointer text-muted-foreground">Histórico</summary>
    <p v-if="state === 'loading'" class="mt-2 text-muted-foreground">Carregando histórico…</p>
    <p v-else-if="state === 'error'" class="mt-2 text-destructive">
      Não foi possível carregar o histórico agora.
    </p>
    <p v-else-if="state === 'ready' && entries.length === 0" class="mt-2 text-muted-foreground">
      Ainda não há versões anteriores.
    </p>
    <ol
      v-else-if="state === 'ready'"
      class="mt-2 space-y-2"
      :aria-label="`Versões anteriores de ${title}`"
    >
      <li
        v-for="entry in entries"
        :key="entry.version"
        class="flex flex-wrap items-center justify-between gap-2"
      >
        <span>{{ describe(entry) }}</span>
        <Button
          v-if="restore"
          variant="outline"
          size="sm"
          :disabled="disabled"
          :aria-label="`Restaurar versão ${entry.version} de &quot;${title}&quot;`"
          @click="restoreEntry(entry)"
        >
          Restaurar
        </Button>
      </li>
    </ol>
  </details>
</template>
