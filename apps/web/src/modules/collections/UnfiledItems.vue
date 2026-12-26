<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import AttachmentThumb from '@/core/attachments/AttachmentThumb.vue'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useRecordLink } from '@/core/ui/useRecordLink'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import { useItemState } from './useItemState'

/** Itens avulsos (ADR-066): vistos como filtro, e não como coleção. */
defineProps<{ canEdit: boolean }>()
const organization = useOrganizationStore()
const { trash, restore } = useItemState()

const PAGE_SIZE = 50
const shown = ref(PAGE_SIZE)
const showTrash = ref(false)
const items = computed(() =>
  organization.selectedItems.filter(
    (item) => item.state === (showTrash.value ? 'deleted' : 'active'),
  ),
)

// Vindo da busca (ADR-111): esta lista não tem formulário, então o item fica marcado nela.
const foundId = ref<string | null>(null)
const linkError = ref<string | null>(null)
useRecordLink(
  'item',
  () => organization.loaded.items,
  async (id) => {
    const position = items.value.findIndex((item) => item.id === id)
    linkError.value = position < 0 ? 'Esse item não está mais neste espaço.' : null
    if (position < 0) return
    foundId.value = id
    shown.value = Math.max(shown.value, position + 1)
    await nextTick()
    const row = document.getElementById(`avulso-${id}`)
    row?.scrollIntoView({ block: 'center' })
    row?.focus()
  },
)
</script>

<template>
  <section aria-labelledby="colecao-titulo" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="colecao-titulo" tabindex="-1" class="outline-none" :class="sectionTitleClass">
        Sem coleção: {{ showTrash ? 'lixeira' : 'itens' }} ({{ items.length }})
      </h2>
      <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
        {{ showTrash ? 'Ver itens' : 'Ver lixeira' }}
      </Button>
    </div>
    <p v-if="linkError" role="alert" class="text-sm text-destructive">{{ linkError }}</p>
    <Skeleton v-if="!organization.loaded.items && !organization.error" label="Carregando itens…" />
    <p v-else-if="items.length === 0" :class="emptyClass">
      {{
        showTrash
          ? 'A lixeira está vazia.'
          : 'Nenhum item sem coleção. Use Cadastrar por foto e deixe o destino vazio.'
      }}
    </p>
    <ul v-else :class="ruledListClass">
      <li
        v-for="item in items.slice(0, shown)"
        :id="`avulso-${item.id}`"
        :key="item.id"
        tabindex="-1"
        class="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
        :class="foundId === item.id ? 'bg-accent text-accent-foreground' : ''"
      >
        <div class="flex min-w-0 items-center gap-3">
          <div v-for="photo in item.photos.slice(0, 1)" :key="photo.id" class="w-20 shrink-0">
            <AttachmentThumb :attachment="photo" />
          </div>
          <p class="break-words font-medium">{{ item.title }}</p>
        </div>
        <Button
          v-if="canEdit && !showTrash"
          variant="ghost"
          size="sm"
          :aria-label="`Enviar para a lixeira: ${item.title}`"
          :disabled="organization.isBusy || !organization.workspaceReady"
          @click="trash(item)"
          >Lixeira</Button
        >
        <Button
          v-else-if="canEdit"
          variant="outline"
          size="sm"
          :aria-label="`Restaurar ${item.title}`"
          :disabled="organization.isBusy || !organization.workspaceReady"
          @click="restore(item)"
          >Restaurar</Button
        >
      </li>
    </ul>
    <div
      v-if="items.length > shown"
      class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
    >
      <p>Mostrando {{ shown }} de {{ items.length }} itens.</p>
      <Button variant="outline" size="sm" @click="shown += PAGE_SIZE">Mostrar mais</Button>
    </div>
  </section>
</template>
