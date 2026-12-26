<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Item } from '@lifeos/contracts'
import { itemLink, matchesSearch } from '@/core/organization/organization.logic'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { isRelated, relatedItems } from '@/core/organization/relations'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass, subsectionClass } from '@/shared/ui/section.variants'

/** Itens relacionados, de qualquer coleção do espaço (ADR-115). Grava na hora, sem esperar o formulário. */
const props = defineProps<{ item: Item }>()
const organization = useOrganizationStore()
organization.loadSpaceItems()

const MAX_SHOWN = 8
const query = ref('')
const feedback = ref<string | null>(null)
const error = ref<string | null>(null)

const related = computed(() => relatedItems(props.item, organization.spaceItems))
const candidates = computed(() =>
  query.value.trim() === ''
    ? []
    : organization.spaceItems.filter(
        (other) =>
          other.id !== props.item.id &&
          other.state === 'active' &&
          !isRelated(props.item, other) &&
          matchesSearch(other.searchKey, query.value),
      ),
)

function placeOf(item: Item): string {
  return (
    organization.collections.find((entry) => entry.id === item.collectionId)?.name ?? 'Sem coleção'
  )
}

async function run(action: Promise<boolean>, done: string): Promise<void> {
  feedback.value = null
  error.value = null
  if (await action) feedback.value = done
  else error.value = organization.actionError
}

async function relate(other: Item): Promise<void> {
  await run(organization.relateItems(props.item, other), `Relacionado a ${other.title}.`)
  if (!error.value) query.value = ''
}
</script>

<template>
  <section aria-labelledby="relacionados-titulo" :class="subsectionClass" class="space-y-3">
    <h3 id="relacionados-titulo" class="text-sm font-medium">Itens relacionados</h3>
    <Skeleton
      v-if="!organization.loaded.spaceItems"
      label="Carregando itens do espaço…"
      :count="1"
    />
    <template v-else>
      <p v-if="related.length === 0" class="text-sm text-muted-foreground">
        Nenhum ainda. A relação aparece nos dois itens e é salva na hora.
      </p>
      <ul v-else :class="ruledListClass" aria-label="Relacionados a este item">
        <li
          v-for="other in related"
          :key="other.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
        >
          <span class="min-w-0 break-words">
            <RouterLink
              :to="itemLink(other)"
              target="_blank"
              class="underline underline-offset-2"
              :aria-label="`Ver ${other.title} em outra aba`"
              >{{ other.title }}</RouterLink
            >
            ({{ placeOf(other) }})
          </span>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Desfazer relação com ${other.title}`"
            :disabled="organization.isBusy"
            @click="
              run(organization.unrelateItems(item, other), `Relação com ${other.title} desfeita.`)
            "
            >Desfazer</Button
          >
        </li>
      </ul>
      <div class="space-y-1">
        <label for="relacionar-busca" class="text-sm font-medium">Relacionar com</label>
        <input
          id="relacionar-busca"
          v-model="query"
          type="search"
          autocomplete="off"
          placeholder="Busque um item deste espaço"
          :class="fieldClass"
          @keydown.enter.prevent
        />
      </div>
      <ul v-if="candidates.length" :class="ruledListClass" aria-label="Itens para relacionar">
        <li
          v-for="other in candidates.slice(0, MAX_SHOWN)"
          :key="other.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
        >
          <span class="min-w-0 break-words">{{ other.title }} ({{ placeOf(other) }})</span>
          <Button
            variant="outline"
            size="sm"
            :aria-label="`Relacionar com ${other.title}`"
            :disabled="organization.isBusy"
            @click="relate(other)"
            >Relacionar</Button
          >
        </li>
      </ul>
      <p
        v-if="query.trim() && candidates.length === 0"
        role="status"
        class="text-sm text-muted-foreground"
      >
        Nenhum outro item encontrado.
      </p>
      <p v-else-if="candidates.length > MAX_SHOWN" class="text-xs text-muted-foreground">
        Mostrando {{ MAX_SHOWN }} de {{ candidates.length }}. Refine a busca para achar os outros.
      </p>
    </template>
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
    <p role="status" class="text-sm text-success empty:hidden">{{ feedback }}</p>
  </section>
</template>
