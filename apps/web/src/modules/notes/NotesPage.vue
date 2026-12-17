<script setup lang="ts">
import { ref } from 'vue'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import NotesPanel from './NotesPanel.vue'
import DiaryPanel from './DiaryPanel.vue'

useOrganizationData()

const TABS = [
  { id: 'notas', label: 'Notas' },
  { id: 'diario', label: 'Diário privado' },
] as const
const tab = ref<(typeof TABS)[number]['id']>('notas')
</script>

<template>
  <div class="space-y-8">
    <PageHeader
      title="Notas e diário"
      description="Notas em Markdown para o seu espaço e um diário que só você vê."
    />

    <div role="tablist" aria-label="Notas e diário" class="flex flex-wrap gap-2">
      <Button
        v-for="option in TABS"
        :id="`aba-${option.id}`"
        :key="option.id"
        role="tab"
        :aria-selected="tab === option.id"
        :aria-controls="`painel-${option.id}`"
        :variant="tab === option.id ? 'default' : 'outline'"
        size="sm"
        @click="tab = option.id"
      >
        {{ option.label }}
      </Button>
    </div>

    <div v-if="tab === 'notas'" id="painel-notas" role="tabpanel" aria-labelledby="aba-notas">
      <NotesPanel />
    </div>
    <div v-else id="painel-diario" role="tabpanel" aria-labelledby="aba-diario">
      <DiaryPanel />
    </div>
  </div>
</template>
