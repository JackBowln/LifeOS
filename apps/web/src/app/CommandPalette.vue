<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { MODULES } from '@/modules/registry'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { cn } from '@/shared/lib/cn'
import { filterCommands, type Command } from './commands'

const open = defineModel<boolean>('open', { required: true })

const router = useRouter()
const preferences = usePreferencesStore()

const query = ref('')
const active = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

const commands = computed<Command[]>(() => [
  ...MODULES.map<Command>((module) => ({
    id: `module:${module.id}`,
    label: module.label,
    keywords: module.description,
    kind: 'Módulo',
    pending: module.loader === undefined,
    run: () => void router.push(module.path),
  })),
  {
    id: 'action:capture-photo',
    label: 'Cadastrar por foto',
    keywords: 'foto câmera imagem arquivo capturar cadastro item coleção',
    kind: 'Ação',
    run: () => void router.push({ path: '/colecoes', query: { foto: '1' } }),
  },
  {
    id: 'action:toggle-sidebar',
    label: preferences.prefs.sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral',
    keywords: 'barra lateral menu navegação mostrar ocultar',
    kind: 'Ação',
    run: () => preferences.toggleSidebar(),
  },
  {
    id: 'action:toggle-theme',
    label: preferences.resolvedTheme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro',
    keywords: 'tema claro escuro aparência cor',
    kind: 'Ação',
    run: () =>
      preferences.update({ theme: preferences.resolvedTheme === 'dark' ? 'light' : 'dark' }),
  },
])

const results = computed(() => filterCommands(commands.value, query.value))
const activeId = computed(() => (results.value[active.value] ? `cmd-${active.value}` : undefined))

watch(open, async (isOpen) => {
  if (isOpen) {
    query.value = ''
    active.value = 0
    await nextTick()
    inputRef.value?.focus()
  }
})

watch(query, () => (active.value = 0))

function move(step: number): void {
  const total = results.value.length
  if (total === 0) return
  active.value = (active.value + step + total) % total
}

function execute(command: Command | undefined): void {
  if (!command) return
  open.value = false
  command.run()
}

function onEnter(): void {
  execute(results.value[active.value])
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-black/40" />
      <DialogContent
        class="fixed top-[12dvh] left-1/2 z-50 flex max-h-[70dvh] w-[min(92vw,38rem)] -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
      >
        <DialogTitle class="sr-only">Buscar ou executar ação</DialogTitle>
        <DialogDescription class="sr-only">
          Digite o nome de um módulo ou ação. Use as setas para escolher e Enter para abrir.
        </DialogDescription>

        <div class="flex items-center gap-3 border-b border-border px-4">
          <Search class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref="inputRef"
            v-model="query"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-autocomplete="list"
            :aria-activedescendant="activeId"
            placeholder="Buscar módulo ou ação…"
            autocomplete="off"
            class="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.enter.prevent="onEnter"
          />
        </div>

        <ul
          id="palette-results"
          role="listbox"
          aria-label="Resultados"
          class="min-h-0 flex-1 overflow-y-auto p-2"
        >
          <li
            v-for="(command, index) in results"
            :id="`cmd-${index}`"
            :key="command.id"
            role="option"
            :aria-selected="index === active"
            :class="
              cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm',
                index === active ? 'bg-accent text-accent-foreground' : 'text-foreground',
              )
            "
            @mousemove="active = index"
            @click="execute(command)"
          >
            <span class="truncate">{{ command.label }}</span>
            <span class="shrink-0 text-xs text-muted-foreground">
              {{ command.pending ? 'Em breve' : command.kind }}
            </span>
          </li>
        </ul>

        <p
          v-if="results.length === 0"
          role="status"
          class="px-4 pb-6 pt-2 text-sm text-muted-foreground"
        >
          Nenhum resultado para “{{ query }}”.
        </p>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
