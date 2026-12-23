<script setup lang="ts">
import { computed } from 'vue'
import type { Duplicate } from '@/core/organization/capture.logic'
import { useOrganizationStore } from '@/core/organization/organization.store'

/** Aviso de possível duplicata (ADR-112). Não bloqueia nem mescla: a pessoa decide se salva. */
const props = defineProps<{ duplicates: Duplicate[] }>()
const organization = useOrganizationStore()

const MAX_SHOWN = 3
const shown = computed(() => props.duplicates.slice(0, MAX_SHOWN))

const REASON = { code: 'mesmo código de barras', image: 'foto parecida' } as const

function placeOf({ item }: Duplicate): string {
  return (
    organization.collections.find((entry) => entry.id === item.collectionId)?.name ?? 'Sem coleção'
  )
}

function linkTo({ item }: Duplicate) {
  return {
    path: '/colecoes',
    query: { ...(item.collectionId ? { colecao: item.collectionId } : {}), item: item.id },
  }
}
</script>

<template>
  <div role="status">
    <div v-if="duplicates.length" class="space-y-1 rounded-md bg-muted p-3 text-sm">
      <p class="font-medium">Possível duplicata. Nada é mesclado: confira antes de salvar.</p>
      <ul class="space-y-1">
        <li v-for="entry in shown" :key="entry.item.id" class="break-words">
          {{ entry.item.title }} ({{ placeOf(entry) }}): {{ REASON[entry.reason] }}.
          <RouterLink
            :to="linkTo(entry)"
            target="_blank"
            class="underline underline-offset-2"
            :aria-label="`Ver ${entry.item.title} em outra aba`"
            >Ver em outra aba</RouterLink
          >
        </li>
      </ul>
      <p v-if="duplicates.length > MAX_SHOWN">E mais {{ duplicates.length - MAX_SHOWN }}.</p>
    </div>
  </div>
</template>
