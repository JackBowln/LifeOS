<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { Moon, Search, Sun } from 'lucide-vue-next'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import Button from '@/shared/ui/Button.vue'

const emit = defineEmits<{ 'open-palette': [] }>()

const route = useRoute()
const preferences = usePreferencesStore()

const pageTitle = computed(() =>
  typeof route.meta.title === 'string' ? route.meta.title : 'LifeOS',
)
const isDark = computed(() => preferences.resolvedTheme === 'dark')

function toggleTheme(): void {
  preferences.update({ theme: isDark.value ? 'light' : 'dark' })
}

// Mostra a dica do atalho apenas em dispositivos com teclado físico (não em toque).
const showShortcutHint = ref(false)
const mediaQuery =
  typeof window !== 'undefined' ? window.matchMedia('(hover: hover) and (pointer: fine)') : null
const onMediaChange = (event: MediaQueryListEvent) => (showShortcutHint.value = event.matches)
onMounted(() => {
  showShortcutHint.value = mediaQuery?.matches ?? false
  mediaQuery?.addEventListener('change', onMediaChange)
})
onUnmounted(() => mediaQuery?.removeEventListener('change', onMediaChange))
</script>

<template>
  <header
    class="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-8"
  >
    <p class="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground md:text-base">
      <span class="md:hidden font-semibold text-foreground">LifeOS</span>
      <span class="hidden md:inline">{{ pageTitle }}</span>
    </p>

    <Button
      variant="outline"
      size="sm"
      class="hidden w-56 justify-between text-muted-foreground sm:inline-flex"
      aria-haspopup="dialog"
      @click="emit('open-palette')"
    >
      <span class="flex items-center gap-2">
        <Search class="size-4" aria-hidden="true" />
        Buscar ou executar ação
      </span>
      <kbd
        v-if="showShortcutHint && preferences.prefs.shortcutsEnabled"
        class="rounded-sm border border-border px-1.5 font-sans text-[11px]"
      >
        Ctrl K
      </kbd>
    </Button>

    <Button
      variant="ghost"
      size="icon"
      class="sm:hidden"
      aria-label="Buscar ou executar ação"
      @click="emit('open-palette')"
    >
      <Search class="size-5" aria-hidden="true" />
    </Button>

    <Button
      variant="ghost"
      size="icon"
      :aria-label="isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'"
      :title="isDark ? 'Tema claro' : 'Tema escuro'"
      @click="toggleTheme"
    >
      <Sun v-if="isDark" class="size-5" aria-hidden="true" />
      <Moon v-else class="size-5" aria-hidden="true" />
    </Button>
  </header>
</template>
