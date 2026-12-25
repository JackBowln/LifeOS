<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Ellipsis, Star } from 'lucide-vue-next'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from 'reka-ui'
import { useFavoritesStore } from '@/core/ui/favorites.store'
import { isAvailable } from '@/modules/registry'
import Button from '@/shared/ui/Button.vue'
import ModuleIcon from '@/shared/ui/ModuleIcon.vue'
import CreateMenu from './CreateMenu.vue'
import { barModules, favoriteModules, isInside, menuSections } from './navigation'

const moreOpen = ref(false)
const store = useFavoritesStore()
const favorites = computed(() => favoriteModules(store.ids))
const tabs = computed(() => barModules(favorites.value))
const sections = computed(() => menuSections(favorites.value, tabs.value))
// O + fica no meio: metade das abas antes, o resto e Mais depois.
const middle = computed(() => Math.ceil((tabs.value.length + 1) / 2))

const route = useRoute()
const inMore = computed(() => !tabs.value.some((module) => isInside(route.path, module)))

const TAB_CLASS =
  'group isolate flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground transition-[color,scale] duration-150 motion-safe:active:scale-95 aria-[current=page]:text-primary data-[state=open]:text-primary'
const PILL_CLASS =
  'relative grid h-7 w-12 place-items-center before:absolute before:inset-0 before:-z-10 before:scale-x-50 before:rounded-full before:bg-accent before:opacity-0 before:transition-[scale,opacity] before:duration-200 group-aria-[current=page]:before:scale-x-100 group-aria-[current=page]:before:opacity-100'

let editing = false
function editFavorites(): void {
  editing = true
  moreOpen.value = false
}
/** Um diálogo por vez: o editor abre com Mais já fechado, e devolve o foco ao botão Mais. */
function onClosed(): void {
  if (!editing) return
  editing = false
  void nextTick(() => (store.editorOpen = true))
}
</script>

<template>
  <nav
    aria-label="Navegação principal"
    class="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
  >
    <ul class="grid auto-cols-fr grid-flow-col">
      <template v-for="(module, index) in tabs" :key="module.id">
        <li v-if="index === middle" class="grid place-items-center"><CreateMenu sheet /></li>
        <li>
          <RouterLink :to="module.path" :class="TAB_CLASS">
            <span :class="PILL_CLASS">
              <component :is="module.icon" class="size-5" aria-hidden="true" />
            </span>
            <span class="max-w-full truncate">{{ module.shortLabel ?? module.label }}</span>
          </RouterLink>
        </li>
      </template>
      <li v-if="middle >= tabs.length" class="grid place-items-center"><CreateMenu sheet /></li>
      <li>
        <DialogRoot v-model:open="moreOpen">
          <DialogTrigger :class="TAB_CLASS" :aria-current="inMore ? 'page' : undefined">
            <span :class="PILL_CLASS">
              <Ellipsis class="size-5" aria-hidden="true" />
            </span>
            <span>Mais</span>
          </DialogTrigger>
          <DialogPortal>
            <DialogOverlay class="motion-overlay fixed inset-0 z-50 bg-black/40" />
            <DialogContent
              class="motion-sheet fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-popover p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-popover-foreground shadow-xl"
              @close-auto-focus="onClosed"
            >
              <div class="mx-auto mb-4 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
              <DialogTitle class="text-base font-semibold">Todos os módulos</DialogTitle>
              <DialogDescription class="sr-only">
                Lista de módulos do LifeOS. Módulos marcados como em breve ainda não foram
                implementados.
              </DialogDescription>

              <div class="mt-4 space-y-5">
                <section
                  v-for="(section, index) in sections"
                  :key="section.id"
                  class="motion-cascade space-y-2"
                  :style="{ '--i': index }"
                >
                  <h2 class="text-xs font-medium text-muted-foreground">{{ section.label }}</h2>
                  <ul class="grid grid-cols-2 gap-2">
                    <li v-for="module in section.modules" :key="module.id">
                      <DialogClose as-child>
                        <RouterLink
                          :to="module.path"
                          class="flex min-h-11 items-center gap-2 rounded-xl bg-muted px-2 text-sm transition-[background-color,scale] duration-150 hover:bg-secondary motion-safe:active:scale-[0.97]"
                        >
                          <ModuleIcon :icon="module.icon" :hue="module.hue" />
                          <span class="truncate">{{ module.label }}</span>
                          <span v-if="!isAvailable(module)" class="sr-only">(em breve)</span>
                        </RouterLink>
                      </DialogClose>
                    </li>
                  </ul>
                </section>
              </div>
              <Button variant="outline" class="mt-5 w-full" @click="editFavorites">
                <Star class="size-4" aria-hidden="true" />
                Editar favoritas
              </Button>
            </DialogContent>
          </DialogPortal>
        </DialogRoot>
      </li>
    </ul>
  </nav>
</template>
