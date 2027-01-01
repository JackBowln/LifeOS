<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import {
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from 'reka-ui'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import Button from '@/shared/ui/Button.vue'
import { createActionsFor, type CreateAction } from './create-actions'

// Só a barra do computador usa o menu suspenso, que pesa 17 KB (ADR-160).
const ActionMenu = defineAsyncComponent(() => import('@/shared/ui/ActionMenu.vue'))

/** Botão + (ADR-133): folha na barra do celular, menu suspenso na barra de cima. */
defineProps<{ sheet?: boolean }>()

const router = useRouter()
const spaces = useSpacesStore()
const actions = computed(() => createActionsFor(spaces.activeSpace?.role))
const items = computed(() =>
  actions.value.map(({ label, icon, to }) => ({ label, icon, run: () => router.push(to) })),
)

const open = ref(false)
let chosen: CreateAction | null = null

function choose(action: CreateAction): void {
  chosen = action
  open.value = false
}

/** Só com a folha fechada: antes disso ela prende o foco, e o campo da tela o perderia. */
function onClosed(event: Event): void {
  if (!chosen) return
  event.preventDefault()
  void router.push(chosen.to)
  chosen = null
}
</script>

<template>
  <DialogRoot v-if="sheet" v-model:open="open">
    <DialogTrigger
      class="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm transition-[scale] duration-150 motion-safe:active:scale-95"
      aria-label="Criar"
    >
      <Plus class="size-6" aria-hidden="true" />
    </DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="motion-overlay fixed inset-0 z-50 bg-black/40" />
      <DialogContent
        :aria-describedby="undefined"
        class="motion-sheet fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-popover p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-popover-foreground shadow-xl"
        @close-auto-focus="onClosed"
      >
        <DialogTitle class="text-base font-semibold">Criar</DialogTitle>
        <ul class="mt-4 grid grid-cols-2 gap-2">
          <li v-for="action in actions" :key="action.id" class="last:odd:col-span-2">
            <button
              type="button"
              class="flex min-h-12 w-full items-center gap-3 rounded-xl bg-muted px-3 text-left text-sm font-medium transition-[background-color,scale] duration-150 hover:bg-secondary motion-safe:active:scale-[0.97]"
              @click="choose(action)"
            >
              <component
                :is="action.icon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              {{ action.label }}
            </button>
          </li>
        </ul>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>

  <ActionMenu v-else label="Criar" :items="items">
    <Button size="icon" aria-label="Criar" title="Criar">
      <Plus class="size-5" aria-hidden="true" />
    </Button>
  </ActionMenu>
</template>
