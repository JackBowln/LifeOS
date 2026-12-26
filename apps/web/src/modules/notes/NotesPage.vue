<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Lock, NotebookPen } from 'lucide-vue-next'
import { useUiStore } from '@/core/ui/ui.store'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { tabListClass } from '@/shared/ui/section.variants'
import NotesPanel from './NotesPanel.vue'
import DiaryPanel from './DiaryPanel.vue'

useOrganizationData()
const ui = useUiStore()

const TABS = [
  { id: 'notas', label: 'Notas', icon: NotebookPen },
  { id: 'diario', label: 'Diário privado', icon: Lock },
] as const
const tab = ref<(typeof TABS)[number]['id']>('notas')
// Um link para uma nota, ou para criar uma, precisa do painel delas, que lê o endereço.
const route = useRoute()
watch(
  () => route.query.nota ?? route.query.novo,
  (link) => {
    if (link) tab.value = 'notas'
  },
)
/** Com uma nota aberta, a tela do celular é só dela. */
const noteOpen = computed(() => tab.value === 'notas' && typeof route.query.nota === 'string')
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      v-show="!ui.focusMode"
      :class="{ 'max-lg:hidden': noteOpen }"
      title="Notas e diário"
      description="Notas em Markdown para o seu espaço e um diário que só você vê."
    />

    <div
      v-show="!ui.focusMode"
      role="tablist"
      aria-label="Notas e diário"
      :class="[tabListClass, { 'max-lg:hidden': noteOpen }]"
    >
      <Button
        v-for="option in TABS"
        :id="`aba-${option.id}`"
        :key="option.id"
        role="tab"
        :aria-selected="tab === option.id"
        :aria-controls="`painel-${option.id}`"
        variant="tab"
        size="sm"
        @click="tab = option.id"
      >
        <component :is="option.icon" class="size-4" aria-hidden="true" />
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
