<script setup lang="ts">
import { computed, defineAsyncComponent, useTemplateRef, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import Sidebar from './Sidebar.vue'
import TopBar from './TopBar.vue'
import MobileNav from './MobileNav.vue'
import OfflineBar from './OfflineBar.vue'
import HabitReminderBar from './HabitReminderBar.vue'
import AssistantNoticeBar from './AssistantNoticeBar.vue'
import { useUiStore } from '@/core/ui/ui.store'

// Só aparecem depois de um toque ou atalho: chegam logo após a primeira tela, sem atrasá-la (ADR-160).
const CommandPalette = defineAsyncComponent(() => import('./CommandPalette.vue'))
const FavoritesDialog = defineAsyncComponent(() => import('./FavoritesDialog.vue'))

const ui = useUiStore()
const paletteOpen = computed({
  get: () => ui.paletteOpen,
  set: (value: boolean) => ui.setPaletteOpen(value),
})

// Anima só a chegada da tela nova. Observar a rota declarada, e não o endereço, deixa filtros e
// abas parados; animar o contêiner, sem <Transition>, não remonta a página.
const route = useRoute()
const page = useTemplateRef('page')
watch(
  () => route.matched.at(-1)?.path,
  () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    page.value?.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    )
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="flex min-h-dvh">
    <Sidebar v-if="!ui.focusMode" class="sticky top-0 hidden h-dvh md:flex" />

    <div class="flex min-w-0 flex-1 flex-col">
      <TopBar v-if="!ui.focusMode" @open-palette="ui.openPalette()" />

      <OfflineBar />
      <HabitReminderBar v-if="!ui.focusMode" />
      <AssistantNoticeBar v-if="!ui.focusMode" />

      <main id="conteudo" tabindex="-1" class="flex-1 pb-28 outline-none md:pb-10">
        <div ref="page" class="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-8">
          <RouterView />
        </div>
      </main>
    </div>

    <MobileNav v-if="!ui.focusMode" class="md:hidden" />
    <CommandPalette v-model:open="paletteOpen" />
    <FavoritesDialog />
  </div>
</template>
