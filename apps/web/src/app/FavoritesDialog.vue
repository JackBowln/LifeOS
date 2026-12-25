<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { FAVORITES_MAX, useFavoritesStore } from '@/core/ui/favorites.store'
import { MODULES, isAvailable, type ModuleDefinition } from '@/modules/registry'
import Button from '@/shared/ui/Button.vue'
import ModuleIcon from '@/shared/ui/ModuleIcon.vue'
import { favoriteModules } from './navigation'

/** Editor de favoritas (ADR-133), aberto por Configurações e por Mais. Cada mudança vale na hora. */
const favorites = useFavoritesStore()
const chosen = computed(() => favoriteModules(favorites.ids))
const others = computed(() => MODULES.filter((m) => isAvailable(m) && !chosen.value.includes(m)))
const full = computed(() => chosen.value.length >= FAVORITES_MAX)
const announcement = ref('')
const wide = ref(false)
watch(
  () => favorites.editorOpen,
  (open) => {
    announcement.value = ''
    if (open) wide.value = window.matchMedia('(min-width: 768px)').matches
  },
)

/** A linha muda de lugar na lista, e o navegador tira o foco de quem é movido. */
async function save(next: ModuleDefinition[], text: string, focusId: string): Promise<void> {
  favorites.set(next.map((m) => m.id))
  announcement.value = text
  await nextTick()
  document.getElementById(focusId)?.focus()
}

function toggle(module: ModuleDefinition): void {
  const on = !chosen.value.includes(module)
  const next = on ? [...chosen.value, module] : chosen.value.filter((m) => m !== module)
  void save(
    next,
    `${module.label}: ${on ? 'nas favoritas' : 'fora das favoritas'}.`,
    `favorita-${module.id}`,
  )
}

function move(module: ModuleDefinition, step: -1 | 1): void {
  const next = [...chosen.value]
  const to = next.indexOf(module) + step
  next.splice(to - step, 1)
  next.splice(to, 0, module)
  // Na ponta, o botão usado fica desabilitado: o foco vai para o da outra direção.
  const atEdge = to === (step === -1 ? 0 : next.length - 1)
  const direction = (step === -1) !== atEdge ? 'subir' : 'descer'
  void save(
    next,
    `${module.label}: posição ${to + 1} de ${next.length}.`,
    `${direction}-${module.id}`,
  )
}
</script>

<template>
  <DialogRoot v-model:open="favorites.editorOpen">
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
        <DialogTitle class="px-5 pt-5 text-base font-semibold">Editar favoritas</DialogTitle>
        <DialogDescription class="px-5 pt-1 text-sm text-muted-foreground">
          Até {{ FAVORITES_MAX }} telas. No celular, as três primeiras ficam na barra; no
          computador, todas ficam no topo do menu lateral. Vale só neste aparelho.
        </DialogDescription>

        <div class="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <p v-if="!chosen.length" class="text-sm text-muted-foreground">
            Nenhuma favorita. A barra do celular mostra só o Hoje.
          </p>
          <ul
            v-for="(list, index) in [chosen, others]"
            v-show="list.length"
            :key="index"
            :aria-label="index ? 'Outras telas' : 'Favoritas'"
            class="divide-y divide-border rounded-xl bg-muted px-3"
          >
            <li v-for="(module, position) in list" :key="module.id" class="flex items-center gap-1">
              <label
                class="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm has-disabled:cursor-default"
              >
                <input
                  :id="`favorita-${module.id}`"
                  type="checkbox"
                  class="size-5 shrink-0 accent-primary"
                  :checked="!index"
                  :disabled="!!index && full"
                  @change="toggle(module)"
                />
                <ModuleIcon :icon="module.icon" :hue="module.hue" />
                <span class="min-w-0 break-words">{{ module.label }}</span>
              </label>
              <template v-if="!index">
                <Button
                  :id="`subir-${module.id}`"
                  variant="ghost"
                  size="icon"
                  :aria-label="`Subir ${module.label}`"
                  :disabled="position === 0"
                  @click="move(module, -1)"
                >
                  <ArrowUp class="size-4" aria-hidden="true" />
                </Button>
                <Button
                  :id="`descer-${module.id}`"
                  variant="ghost"
                  size="icon"
                  :aria-label="`Descer ${module.label}`"
                  :disabled="position === list.length - 1"
                  @click="move(module, 1)"
                >
                  <ArrowDown class="size-4" aria-hidden="true" />
                </Button>
              </template>
            </li>
          </ul>
          <p v-if="full" class="text-sm text-muted-foreground">
            Limite de {{ FAVORITES_MAX }} favoritas. Tire uma para escolher outra.
          </p>
        </div>

        <p class="sr-only" aria-live="polite">{{ announcement }}</p>
        <div class="flex justify-end px-5 pt-3 pb-5">
          <DialogClose as-child><Button>Concluir</Button></DialogClose>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
