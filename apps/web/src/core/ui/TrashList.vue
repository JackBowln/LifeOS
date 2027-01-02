<script setup lang="ts" generic="T extends { id: string; updatedAt: string }">
import { computed, nextTick, ref } from 'vue'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass } from '@/shared/ui/section.variants'
import { useToastStore } from './toast.store'

/** Lixeira recolhida no fim de uma lista (ADR-177). Some quando está vazia; quem só lê não restaura. */
const props = defineProps<{
  title: string
  items: readonly T[]
  label: (item: T) => string
  /** Store que grava: a mensagem de erro sai dele para o aviso. */
  store: { actionError: string | null }
  restore: (item: T) => Promise<boolean>
  canRestore: boolean
  busy?: boolean
}>()
const toast = useToastStore()

const STEP = 20
const open = ref(false)
const max = ref(STEP)
const summary = ref<HTMLElement | null>(null)
const sorted = computed(() =>
  [...props.items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
)

async function bringBack(item: T): Promise<void> {
  const done = { text: `Restaurado: ${props.label(item)}` }
  if (!(await toast.report(props.store, () => props.restore(item), done))) return
  // O botão usado sai da tela com o item.
  await nextTick()
  summary.value?.focus()
}
</script>

<template>
  <details
    v-if="items.length"
    class="text-sm"
    @toggle="open = ($event.target as HTMLDetailsElement).open"
  >
    <summary ref="summary" class="cursor-pointer py-1 pointer-coarse:py-3">
      {{ title }} ({{ items.length }})
    </summary>
    <div v-if="open" class="mt-2 space-y-2">
      <ul :aria-label="title" :class="ruledListClass">
        <li
          v-for="item in sorted.slice(0, max)"
          :key="item.id"
          class="flex items-center justify-between gap-3 py-2"
        >
          <span class="min-w-0 wrap-anywhere">{{ label(item) }}</span>
          <Button
            v-if="canRestore"
            variant="outline"
            size="sm"
            :aria-label="`Restaurar ${label(item)}`"
            :disabled="busy"
            @click="bringBack(item)"
          >
            Restaurar
          </Button>
        </li>
      </ul>
      <Button v-if="items.length > max" variant="outline" size="sm" @click="max += STEP">
        Mostrar mais
      </Button>
    </div>
  </details>
</template>
