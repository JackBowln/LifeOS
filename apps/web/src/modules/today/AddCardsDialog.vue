<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { Plus } from 'lucide-vue-next'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { TODAY_WIDGET_LABEL, type TodayWidgetId } from '@/core/today/today-layout'
import Button from '@/shared/ui/Button.vue'
import ModuleIcon from '@/shared/ui/ModuleIcon.vue'
import { TODAY_CARDS } from './cards'

/** Cartões escondidos, para trazer de volta ao Hoje. Continua aberto para adicionar vários. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ hidden: TodayWidgetId[] }>()
const emit = defineEmits<{ add: [id: TodayWidgetId] }>()

const wide = ref(false)
const announcement = ref('')
watch(open, (isOpen) => {
  announcement.value = ''
  if (isOpen) wide.value = window.matchMedia('(min-width: 768px)').matches
})

/** O botão usado some da lista: o foco vai para o próximo cartão, ou para Fechar. */
async function add(id: TodayWidgetId): Promise<void> {
  const index = props.hidden.indexOf(id)
  emit('add', id)
  announcement.value = `${TODAY_WIDGET_LABEL[id]}: adicionado.`
  await nextTick()
  const next = props.hidden[index] ?? props.hidden[index - 1]
  document.getElementById(next ? `adicionar-${next}` : 'adicionar-fechar')?.focus()
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="motion-overlay fixed inset-0 z-50 bg-black/40" />
      <DialogContent
        class="fixed inset-x-0 z-50 flex flex-col border-border bg-popover text-popover-foreground shadow-xl"
        :class="
          wide
            ? 'motion-dialog top-[8dvh] mx-auto max-h-[84dvh] w-[min(92vw,30rem)] rounded-2xl border'
            : 'motion-sheet bottom-0 max-h-[85dvh] rounded-t-2xl border-t pb-[env(safe-area-inset-bottom)]'
        "
      >
        <DialogTitle class="px-5 pt-5 text-base font-semibold">Adicionar cartões</DialogTitle>
        <DialogDescription class="px-5 pt-1 text-sm text-muted-foreground">
          {{
            hidden.length
              ? 'Cartões escondidos. Cada um volta para o lugar em que estava.'
              : 'Todos os cartões já estão no Hoje.'
          }}
        </DialogDescription>
        <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <ul
            v-if="hidden.length"
            aria-label="Cartões escondidos"
            class="divide-y divide-border rounded-xl bg-muted px-3"
          >
            <li v-for="id in hidden" :key="id" class="flex items-center gap-3 py-2.5 text-sm">
              <ModuleIcon :icon="TODAY_CARDS[id].icon" :hue="TODAY_CARDS[id].hue" />
              <div class="min-w-0 flex-1">
                <p class="font-medium break-words">{{ TODAY_WIDGET_LABEL[id] }}</p>
                <p class="text-xs text-muted-foreground">{{ TODAY_CARDS[id].description }}</p>
              </div>
              <Button
                :id="`adicionar-${id}`"
                variant="outline"
                size="icon-sm"
                :aria-label="`Adicionar ${TODAY_WIDGET_LABEL[id]}`"
                @click="add(id)"
              >
                <Plus class="size-4" aria-hidden="true" />
              </Button>
            </li>
          </ul>
        </div>
        <p class="sr-only" aria-live="polite">{{ announcement }}</p>
        <div class="flex justify-end px-5 pb-5">
          <DialogClose as-child>
            <Button id="adicionar-fechar" variant="outline">Fechar</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
