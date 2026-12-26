<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { Attachment, Collection, Item } from '@lifeos/contracts'
import AttachmentThumb from '@/core/attachments/AttachmentThumb.vue'
import { byUpdatedDesc, UNFILED_VIEW } from '@/core/organization/organization.logic'
import { useOrganizationStore } from '@/core/organization/organization.store'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { emptyClass, sectionClass } from '@/shared/ui/section.variants'
import { thumbsOf } from './collection-fields'

/** Entrada de Coleções (ADR-138): um cartão por coleção, com quantidade e as fotos mais recentes. */
const props = defineProps<{ collections: Collection[]; canEdit: boolean }>()
const organization = useOrganizationStore()

// Trocar de espaço derruba a assinatura; chamar de novo com ela aberta não faz nada.
watch(
  [() => organization.workspaceReady, () => organization.loaded.spaceItems],
  ([ready]) => ready && organization.loadSpaceItems(),
  { immediate: true },
)

const THUMBS = 3
interface Card {
  id: string
  name: string
  count: number
  thumbs: Attachment[]
}
const cards = computed<Card[]>(() => {
  const byCollection = new Map<string | null, Item[]>()
  for (const item of byUpdatedDesc(organization.spaceItems))
    if (item.state === 'active')
      byCollection.set(item.collectionId, [...(byCollection.get(item.collectionId) ?? []), item])
  const card = (id: string, name: string, collection: Collection | null): Card => {
    const items = byCollection.get(collection?.id ?? null) ?? []
    const thumbs = items.flatMap((item) => thumbsOf(item, collection?.fields ?? []).slice(0, 1))
    return { id, name, count: items.length, thumbs: thumbs.slice(0, THUMBS) }
  }
  // Sem conseguir ler os itens, o cartão dos avulsos continua à mão.
  const hasUnfiled =
    Boolean(organization.error) ||
    organization.spaceItems.some((item) => item.collectionId === null)
  return [
    ...props.collections.map((entry) => card(entry.id, entry.name, entry)),
    ...(hasUnfiled ? [card(UNFILED_VIEW, 'Sem coleção', null)] : []),
  ]
})
</script>

<template>
  <section
    aria-labelledby="suas-colecoes"
    :class="cards.length ? '' : sectionClass"
    class="space-y-3"
  >
    <h2 id="suas-colecoes" class="text-lg font-semibold tracking-tight">
      Suas coleções ({{ collections.length }})
    </h2>
    <p v-if="organization.error" role="alert" class="text-sm text-destructive">
      {{ organization.error }}
    </p>
    <Skeleton v-else-if="!organization.loaded.collections" label="Carregando coleções…" />
    <p v-else-if="collections.length === 0" :class="emptyClass">
      Nenhuma coleção ainda.{{
        canEdit ? ' Toque em Nova coleção e escolha os campos dos itens.' : ''
      }}
    </p>
    <ul
      v-if="organization.loaded.collections && cards.length"
      aria-label="Suas coleções"
      class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      <li v-for="card in cards" :key="card.id">
        <article :class="sectionClass" class="relative h-full space-y-3 has-[a:hover]:bg-accent/40">
          <div class="flex items-baseline justify-between gap-3">
            <RouterLink
              :id="`colecao-${card.id}`"
              :to="{ query: { colecao: card.id } }"
              class="min-w-0 rounded-sm font-semibold break-words after:absolute after:inset-0 after:rounded-2xl"
              >{{ card.name }}</RouterLink
            >
            <span
              v-if="organization.loaded.spaceItems"
              class="shrink-0 text-sm text-muted-foreground"
              >{{ card.count }} {{ card.count === 1 ? 'item' : 'itens' }}</span
            >
          </div>
          <div v-if="card.thumbs.length" class="grid grid-cols-3 gap-2" aria-hidden="true">
            <AttachmentThumb
              v-for="thumb in card.thumbs"
              :key="thumb.id"
              :attachment="thumb"
              alt=""
              class="h-20!"
            />
          </div>
        </article>
      </li>
    </ul>
  </section>
</template>
