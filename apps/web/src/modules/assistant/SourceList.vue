<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { AssistantKind, AssistantSource } from '@lifeos/contracts'
import { itemLink } from '@/core/organization/organization.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'

/** Registros de origem, com o espaço de cada um. */
const props = defineProps<{ sources: AssistantSource[]; label: string }>()
const spaces = useSpacesStore()

const KIND_LABEL: Record<AssistantKind, string> = {
  tasks: 'Tarefa',
  projects: 'Projeto',
  inbox: 'Caixa de entrada',
  notes: 'Nota',
  items: 'Item de coleção',
}

function routeOf({ kind, id, collectionId }: AssistantSource): RouteLocationRaw {
  if (kind === 'tasks') return { path: '/tarefas', query: { tarefa: id } }
  if (kind === 'projects') return { path: '/projetos', query: { projeto: id } }
  if (kind === 'notes') return { path: '/notas', query: { nota: id } }
  if (kind === 'items') return itemLink({ id, collectionId })
  return '/caixa-de-entrada'
}

const names = computed(() => new Map(spaces.spaces.map(({ id, name }) => [id, name])))
const rows = computed(() =>
  props.sources.map((source) => ({
    ...source,
    route: routeOf(source),
    space: names.value.get(source.workspaceId),
  })),
)
</script>

<template>
  <ol :aria-label="label" class="space-y-1 text-sm">
    <li v-for="(row, index) in rows" :key="`${row.workspaceId}/${row.kind}/${row.id}`">
      <span aria-hidden="true">{{ index + 1 }}. </span>
      <!-- As telas mostram o espaço ativo: abrir o registro troca para o espaço dele. -->
      <RouterLink
        v-if="row.space"
        :to="row.route"
        class="inline-block py-1 font-medium underline underline-offset-4 wrap-anywhere"
        @click="spaces.setActive(row.workspaceId)"
        >{{ row.title }}</RouterLink
      >
      <span v-else class="font-medium wrap-anywhere">{{ row.title }}</span>
      <span class="text-muted-foreground">
        · {{ KIND_LABEL[row.kind] }} · {{ row.space ?? 'espaço que você deixou' }}
      </span>
    </li>
  </ol>
</template>
