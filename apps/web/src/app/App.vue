<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useUiStore } from '@/core/ui/ui.store'
import { useGlobalShortcuts } from '@/core/shortcuts/useGlobalShortcuts'
import ConfirmHost from './ConfirmHost.vue'
import ToastHost from './ToastHost.vue'

const preferences = usePreferencesStore()
const ui = useUiStore()

// Atalhos ficam na raiz (e não no shell) para estarem ativos desde a montagem da aplicação,
// inclusive antes da primeira navegação assíncrona terminar.
useGlobalShortcuts(
  () => {
    // Por cima de uma folha ou pergunta aberta, a busca disputaria o foco com ela.
    if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) ui.openPalette()
  },
  () => preferences.toggleSidebar(),
)

onMounted(() => preferences.startSystemThemeSync())
onUnmounted(() => preferences.stopSystemThemeSync())
</script>

<template>
  <RouterView />
  <ToastHost />
  <ConfirmHost />
</template>
