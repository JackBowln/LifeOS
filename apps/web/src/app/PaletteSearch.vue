<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'
import { MODULES } from '@/modules/registry'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useAuthStore } from '@/core/auth/auth.store'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { cn } from '@/shared/lib/cn'
import { createActionsFor } from './create-actions'
import { filterCommands, type Command } from './commands'
import { CONTENT_KINDS, CONTENT_LABEL, searchContent, type ContentKind } from './content-search'

/**
 * Corpo da paleta. Só existe com ela aberta: assim os dados do espaço só são assinados por quem
 * busca (ADR-111).
 */
const emit = defineEmits<{ close: [] }>()

useWorkspaceData()
useOrganizationData()
const auth = useAuthStore()
const spaces = useSpacesStore()
const work = useWorkStore()
const organization = useOrganizationStore()
watch(
  () => organization.workspaceReady && spaces.activeSpace?.id,
  () => organization.loadSpaceItems(),
  { immediate: true },
)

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
  ...createActionsFor(spaces.activeSpace?.role).map<Command>((action) => ({
    id: `create:${action.id}`,
    label: action.command,
    keywords: action.keywords,
    kind: 'Ação',
    run: () => void router.push(action.to),
  })),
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

type Filter = 'all' | 'command' | ContentKind
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'command', label: 'Módulos e ações' },
  ...CONTENT_KINDS.map((kind) => ({ id: kind, label: CONTENT_LABEL[kind].many })),
]
const filter = ref<Filter>('all')

interface Option {
  id: string
  label: string
  detail: string
  kind: string
  run: () => void
}

// Sem texto, "Tudo" mostra só os comandos. Com um tipo escolhido, mostra os mais recentes dele.
const showsContent = computed(
  () => filter.value !== 'command' && (filter.value !== 'all' || query.value.trim() !== ''),
)
const content = computed(() =>
  showsContent.value && filter.value !== 'command'
    ? searchContent(
        {
          notes: organization.notes,
          tasks: work.tasks,
          documents: organization.documents,
          items: organization.spaceItems,
          collections: organization.collections,
        },
        { workspaceId: spaces.activeSpace?.id ?? null, uid: auth.user?.uid ?? null },
        query.value,
        filter.value,
      )
    : { results: [], total: 0 },
)
const loading = computed(() => {
  const { notes, documents, collections, spaceItems } = organization.loaded
  return showsContent.value && !(work.ready && notes && documents && collections && spaceItems)
})
const loadError = computed(() => (showsContent.value ? (organization.error ?? work.error) : null))

const commandOptions = computed(() =>
  filter.value === 'all' || filter.value === 'command'
    ? filterCommands(commands.value, query.value)
    : [],
)
// Comando achado só pelas palavras escondidas fica depois do conteúdo.
const byLabel = computed(
  () =>
    new Set(
      filterCommands(
        commandOptions.value.map((command) => ({ ...command, keywords: '' })),
        query.value,
      ).map((command) => command.id),
    ),
)

function optionOf(command: Command): Option {
  return {
    id: command.id,
    label: command.label,
    detail: '',
    kind: command.pending ? 'Em breve' : command.kind,
    run: command.run,
  }
}

const results = computed<Option[]>(() => [
  ...commandOptions.value.filter((command) => byLabel.value.has(command.id)).map(optionOf),
  ...content.value.results.map((entry) => ({
    id: `${entry.kind}:${entry.id}`,
    label: entry.label,
    detail: entry.detail,
    kind: CONTENT_LABEL[entry.kind].one,
    run: () => void router.push(entry.to),
  })),
  ...commandOptions.value.filter((command) => !byLabel.value.has(command.id)).map(optionOf),
])
const hiddenCount = computed(() => content.value.total - content.value.results.length)
const activeId = computed(() => (results.value[active.value] ? `cmd-${active.value}` : undefined))

const statusText = computed(() => {
  if (loadError.value) return ''
  if (loading.value) return 'Carregando o conteúdo do espaço…'
  if (results.value.length === 0)
    return query.value.trim()
      ? `Nenhum resultado para “${query.value.trim()}”.`
      : 'Nada deste tipo no espaço ativo.'
  if (hiddenCount.value > 0)
    return filter.value === 'all'
      ? `Mais ${hiddenCount.value} no conteúdo. Escolha um tipo para ver mais.`
      : `Mais ${hiddenCount.value}. Escreva mais para achar.`
  return ''
})

onMounted(() => inputRef.value?.focus())

watch([query, filter], () => (active.value = 0))

function choose(next: Filter): void {
  filter.value = next
  inputRef.value?.focus()
}

function move(step: number): void {
  const total = results.value.length
  if (total === 0) return
  active.value = (active.value + step + total) % total
  void nextTick(() =>
    document.getElementById(`cmd-${active.value}`)?.scrollIntoView({ block: 'nearest' }),
  )
}

function execute(option: Option | undefined): void {
  if (!option) return
  emit('close')
  option.run()
}

function onEnter(): void {
  execute(results.value[active.value])
}
</script>

<template>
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
      placeholder="Buscar em tudo…"
      autocomplete="off"
      class="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="onEnter"
    />
  </div>

  <div
    role="group"
    aria-label="Filtrar por tipo"
    class="flex shrink-0 flex-wrap gap-1 border-b border-border px-3 py-2"
  >
    <button
      v-for="option in FILTERS"
      :key="option.id"
      type="button"
      :aria-pressed="filter === option.id"
      class="min-h-8 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"
      @click="choose(option.id)"
    >
      {{ option.label }}
    </button>
  </div>

  <ul
    id="palette-results"
    role="listbox"
    aria-label="Resultados"
    class="min-h-0 flex-1 overflow-y-auto p-2"
  >
    <li
      v-for="(option, index) in results"
      :id="`cmd-${index}`"
      :key="option.id"
      role="option"
      :aria-selected="index === active"
      :class="
        cn(
          'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm',
          index === active ? 'bg-accent text-accent-foreground' : 'text-foreground',
        )
      "
      @mousemove="active = index"
      @click="execute(option)"
    >
      <span class="min-w-0">
        <span class="block truncate">{{ option.label }}</span>
        <span v-if="option.detail" class="block truncate text-xs text-muted-foreground">
          {{ option.detail }}
        </span>
      </span>
      <span class="shrink-0 text-xs text-muted-foreground">{{ option.kind }}</span>
    </li>
  </ul>

  <p
    v-if="loadError"
    role="alert"
    class="border-t border-border px-4 py-3 text-sm text-destructive"
  >
    {{ loadError }}
  </p>
  <p
    role="status"
    class="text-sm text-muted-foreground"
    :class="statusText ? 'border-t border-border px-4 py-3' : ''"
  >
    {{ statusText }}
  </p>
</template>
