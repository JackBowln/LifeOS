<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Ellipsis } from 'lucide-vue-next'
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
import { MODULE_GROUPS, MODULES, MOBILE_PRIMARY_MODULES, isAvailable } from '@/modules/registry'
import ModuleIcon from '@/shared/ui/ModuleIcon.vue'
import { cn } from '@/shared/lib/cn'

const moreOpen = ref(false)
const moreItems = computed(() => MODULES.filter((m) => !m.mobilePrimary))
</script>

<template>
  <nav
    aria-label="Navegação principal"
    class="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
  >
    <ul class="grid grid-cols-5">
      <li v-for="module in MOBILE_PRIMARY_MODULES" :key="module.id">
        <RouterLink
          :to="module.path"
          :class="
            cn(
              'group isolate flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-muted-foreground transition-[color,scale] duration-150 motion-safe:active:scale-95',
              'aria-[current=page]:text-primary',
            )
          "
        >
          <span
            class="relative grid h-7 w-12 place-items-center before:absolute before:inset-0 before:-z-10 before:scale-x-50 before:rounded-full before:bg-accent before:opacity-0 before:transition-[scale,opacity] before:duration-200 group-aria-[current=page]:before:scale-x-100 group-aria-[current=page]:before:opacity-100"
          >
            <component :is="module.icon" class="size-5" aria-hidden="true" />
          </span>
          <span class="max-w-full truncate">{{ module.label }}</span>
        </RouterLink>
      </li>
      <li>
        <DialogRoot v-model:open="moreOpen">
          <DialogTrigger
            class="flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-muted-foreground transition-[color,scale] duration-150 motion-safe:active:scale-95 data-[state=open]:text-primary"
          >
            <span class="grid h-7 place-items-center">
              <Ellipsis class="size-5" aria-hidden="true" />
            </span>
            <span>Mais</span>
          </DialogTrigger>
          <DialogPortal>
            <DialogOverlay class="motion-overlay fixed inset-0 z-50 bg-black/40" />
            <DialogContent
              class="motion-sheet fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-popover p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-popover-foreground shadow-xl"
            >
              <div class="mx-auto mb-4 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
              <DialogTitle class="text-base font-semibold">Todos os módulos</DialogTitle>
              <DialogDescription class="sr-only">
                Lista de módulos do LifeOS. Módulos marcados como em breve ainda não foram
                implementados.
              </DialogDescription>

              <div class="mt-4 space-y-5">
                <section
                  v-for="(group, index) in MODULE_GROUPS"
                  :key="group.id"
                  class="motion-cascade space-y-2"
                  :style="{ '--i': index }"
                >
                  <h2 class="text-xs font-medium text-muted-foreground">{{ group.label }}</h2>
                  <ul class="grid grid-cols-2 gap-2">
                    <li
                      v-for="module in moreItems.filter((m) => m.group === group.id)"
                      :key="module.id"
                    >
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
            </DialogContent>
          </DialogPortal>
        </DialogRoot>
      </li>
    </ul>
  </nav>
</template>
