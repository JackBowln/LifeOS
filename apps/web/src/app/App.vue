<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useUiStore } from '@/core/ui/ui.store'
import { useGlobalShortcuts } from '@/core/shortcuts/useGlobalShortcuts'
import ToastHost from './ToastHost.vue'

const ConfirmHost = defineAsyncComponent(() => import('./ConfirmHost.vue'))

const preferences = usePreferencesStore()
const ui = useUiStore()
const route = useRoute()

// Trocar de tela não recarrega a página, então o leitor de tela não diz nada sozinho. A primeira
// tela fica de fora: nela, o próprio navegador lê o título.
const announcement = ref('')
watch(
  () => route.meta.title,
  (title, before) => {
    if (before && typeof title === 'string') announcement.value = title
  },
)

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
  <!-- Igual ao do index.html: segura a abertura enquanto o login responde. -->
  <div v-if="route.matched.length === 0" class="grid min-h-dvh place-items-center">
    <p class="flex items-center gap-3 text-sm text-muted-foreground">
      <img src="/icon.svg" alt="" width="32" height="32" class="size-8" />
      Abrindo o LifeOS…
    </p>
  </div>
  <RouterView v-else />
  <p class="sr-only" aria-live="polite" data-testid="tela-anunciada">{{ announcement }}</p>
  <ToastHost />
  <ConfirmHost />
</template>
