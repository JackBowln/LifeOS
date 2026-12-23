<script setup lang="ts">
import { computed } from 'vue'
import { RouterView } from 'vue-router'
import Sidebar from './Sidebar.vue'
import TopBar from './TopBar.vue'
import MobileNav from './MobileNav.vue'
import CommandPalette from './CommandPalette.vue'
import OfflineBar from './OfflineBar.vue'
import HabitReminderBar from './HabitReminderBar.vue'
import { useUiStore } from '@/core/ui/ui.store'

const ui = useUiStore()
const paletteOpen = computed({
  get: () => ui.paletteOpen,
  set: (value: boolean) => ui.setPaletteOpen(value),
})
</script>

<template>
  <div class="flex min-h-dvh">
    <Sidebar v-if="!ui.focusMode" class="sticky top-0 hidden h-dvh md:flex" />

    <div class="flex min-w-0 flex-1 flex-col">
      <TopBar v-if="!ui.focusMode" @open-palette="ui.openPalette()" />

      <OfflineBar />
      <HabitReminderBar v-if="!ui.focusMode" />

      <main id="conteudo" tabindex="-1" class="flex-1 pb-28 outline-none md:pb-10">
        <div class="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-8">
          <RouterView />
        </div>
      </main>
    </div>

    <MobileNav v-if="!ui.focusMode" class="md:hidden" />
    <CommandPalette v-model:open="paletteOpen" />
  </div>
</template>
