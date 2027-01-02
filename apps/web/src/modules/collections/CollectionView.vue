<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { ArrowDownUp, Camera, Columns3, Download, Plus, Trash2 } from 'lucide-vue-next'
import type { Collection, Item } from '@lifeos/contracts'
import AttachmentThumb from '@/core/attachments/AttachmentThumb.vue'
import {
  filterItems,
  groupItems,
  isFilterableField,
  isGroupableField,
  isSortableField,
  MAX_SUFFIX,
  sortItems,
  takeGroups,
  type FieldFilters,
  type ItemSort,
} from '@/core/organization/collection-view'
import { matchesSearch } from '@/core/organization/organization.logic'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useRecordLink } from '@/core/ui/useRecordLink'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import Carousel from '@/shared/ui/Carousel.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import CollectionIoPanel from './CollectionIoPanel.vue'
import CollectionItemActions from './CollectionItemActions.vue'
import CollectionStats from './CollectionStats.vue'
import DiscogsCredit from './DiscogsCredit.vue'
import ItemSheet from './ItemSheet.vue'
import ReaderAttachments from './ReaderAttachments.vue'
import { shownText, thumbsOf } from './collection-fields'
import { useItemState } from './useItemState'

/** Uma coleção aberta (ADR-138): fotos recentes, busca, filtros recolhidos e as visões dos itens. */
const props = defineProps<{
  collection: Collection
  collections: Collection[]
  workspaceId: string
  canEdit: boolean
}>()
const emit = defineEmits<{ capture: []; addField: [] }>()
const organization = useOrganizationStore()
const { trash, restore } = useItemState()
const sheet = useTemplateRef<InstanceType<typeof ItemSheet>>('sheet')

const query = ref('')
const showTrash = ref(false)

// Filtros e ordenação (ADR-064): valem só para a coleção aberta.
const filters = ref<FieldFilters>({})
const sort = ref<ItemSort>({ key: '', dir: 'asc' })
const filterFields = computed(() => props.collection.fields.filter(isFilterableField))
const groupFields = computed(() => props.collection.fields.filter(isGroupableField))
const sortFields = computed(() => props.collection.fields.filter(isSortableField))

// Visão e agrupamento (ADR-065). A visão vale para todas as coleções; o agrupamento, só para a aberta.
const VIEWS = [
  { value: 'tabela', label: 'Tabela' },
  { value: 'lista', label: 'Lista' },
  { value: 'galeria', label: 'Galeria' },
  { value: 'estatisticas', label: 'Estatísticas' },
] as const
const view = defineModel<string>('view', { required: true })
const groupKey = ref('')
/** Itens mostrados por vez nas listas. Trocar busca, filtro, ordem ou grupo volta para o início. */
const PAGE_SIZE = 50
const shown = ref(PAGE_SIZE)
watch([query, filters, sort, groupKey, showTrash], () => (shown.value = PAGE_SIZE), { deep: true })

const visibleItems = computed(() =>
  sortItems(
    filterItems(
      organization.selectedItems.filter(
        (item) =>
          item.state === (showTrash.value ? 'deleted' : 'active') &&
          matchesSearch(item.searchKey, query.value),
      ),
      props.collection.fields,
      filters.value,
    ),
    sort.value,
  ),
)
const groups = computed(() =>
  groupItems(visibleItems.value, props.collection.fields, groupKey.value),
)
const pagedGroups = computed(() => takeGroups(groups.value, shown.value))
const activeItems = computed(() =>
  organization.selectedItems.filter((item) => item.state === 'active'),
)
/** Quantos filtros, ordem e agrupamento estão valendo com o painel recolhido. */
const inUse = computed(
  () =>
    Object.values(filters.value).filter((value) => value !== '' && value !== undefined).length +
    (sort.value.key ? 1 : 0) +
    (groupKey.value ? 1 : 0),
)

const RECENT_MAX = 12
/** Uma foto por item, dos alterados há menos tempo. */
const recent = computed(() =>
  activeItems.value
    .flatMap((item) => {
      const [photo] = thumbsOf(item, props.collection.fields)
      return photo ? [{ item, photo }] : []
    })
    .slice(0, RECENT_MAX),
)

/** Resumo de uma linha da lista: "Campo: valor" dos campos preenchidos. */
function summaryOf(item: Item): string {
  return props.collection.fields
    .map((field) => {
      const text = shownText(field, item.values[field.key])
      return text === '' ? '' : `${field.label}: ${text}`
    })
    .filter((part) => part !== '')
    .join(' · ')
}

const hasImageField = computed(() =>
  props.collection.fields.some((field) => field.type === 'image'),
)
const emptyText = computed(() => {
  if (query.value.trim() || inUse.value) return 'Nenhum item com essa busca e esses filtros.'
  return props.canEdit
    ? 'Nenhum item ainda. Toque em Novo item para adicionar o primeiro.'
    : 'Nenhum item ainda.'
})

const transferring = ref(false)
const actions = computed(() => [
  ...(props.canEdit
    ? [
        { label: 'Cadastrar por foto', icon: Camera, run: () => emit('capture') },
        { label: 'Acrescentar campo', icon: Columns3, run: () => emit('addField') },
      ]
    : []),
  {
    label: props.canEdit ? 'Importar e exportar' : 'Exportar',
    icon: props.canEdit ? ArrowDownUp : Download,
    run: () => (transferring.value = true),
  },
  {
    label: showTrash.value ? 'Ver itens' : 'Ver lixeira',
    icon: Trash2,
    run: () => (showTrash.value = !showTrash.value),
  },
])

// Item vindo da busca ou de um link (ADR-111).
const linkError = ref<string | null>(null)
useRecordLink(
  'item',
  () => organization.loaded.items && sheet.value !== null,
  (id) => {
    const item = organization.selectedItems.find(
      (entry: Item) => entry.id === id && entry.state === 'active',
    )
    linkError.value = item ? null : 'Esse item não está mais neste espaço.'
    if (item) void sheet.value?.open(item)
  },
)
</script>

<template>
  <section aria-labelledby="colecao-titulo" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <h2 id="colecao-titulo" tabindex="-1" :class="sectionTitleClass" class="outline-none">
          <span class="min-w-0 break-words"
            >{{ collection.name }}: {{ showTrash ? 'lixeira' : 'itens' }} ({{
              visibleItems.length
            }})</span
          >
        </h2>
        <p v-if="collection.description" class="max-w-prose text-sm text-muted-foreground">
          {{ collection.description }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <Button
          v-if="canEdit"
          size="sm"
          :disabled="!organization.workspaceReady"
          @click="sheet?.open()"
        >
          <Plus class="size-4" aria-hidden="true" />Novo item
        </Button>
        <ActionMenu :label="`Mais ações de ${collection.name}`" :items="actions" />
      </div>
    </div>
    <p v-if="linkError" role="alert" class="text-sm text-destructive">{{ linkError }}</p>

    <section v-if="recent.length && !showTrash" aria-labelledby="fotos-recentes" class="space-y-2">
      <h3 id="fotos-recentes" class="text-sm font-medium">Fotos recentes</h3>
      <Carousel label="Fotos recentes">
        <li v-for="{ item, photo } in recent" :key="item.id" class="w-32">
          <button
            type="button"
            class="w-full space-y-1 rounded-md text-left text-xs focus-visible:-outline-offset-2"
            @click="sheet?.open(item)"
          >
            <AttachmentThumb :attachment="photo" alt="" />
            <span class="sr-only">Abrir </span>
            <span class="block truncate">{{ item.title }}</span>
          </button>
        </li>
      </Carousel>
    </section>

    <div class="space-y-1">
      <label for="itens-busca" class="text-sm font-medium">Buscar nesta coleção</label>
      <input
        id="itens-busca"
        v-model="query"
        type="search"
        :class="fieldClass"
        placeholder="Qualquer texto dos campos"
      />
    </div>
    <div class="space-y-1">
      <span id="colecao-visao" class="text-sm font-medium">Visão</span>
      <div role="group" aria-labelledby="colecao-visao" class="flex flex-wrap gap-1">
        <Button
          v-for="option in VIEWS"
          :key="option.value"
          size="sm"
          :variant="view === option.value ? 'default' : 'outline'"
          :aria-pressed="view === option.value"
          @click="view = option.value"
          >{{ option.label }}</Button
        >
      </div>
    </div>
    <details class="text-sm">
      <summary class="cursor-pointer py-1 font-medium pointer-coarse:py-3">
        Filtros e ordem{{ inUse ? ` (${inUse})` : '' }}
      </summary>
      <div class="mt-2 flex flex-wrap items-end gap-3">
        <div v-for="field in filterFields" :key="field.key" class="space-y-1">
          <label :for="`filtro-${field.key}`" class="text-sm font-medium">{{ field.label }}</label>
          <select
            v-if="isGroupableField(field)"
            :id="`filtro-${field.key}`"
            v-model="filters[field.key]"
            :class="fieldClass"
          >
            <option value="">Todos</option>
            <template v-if="field.type === 'boolean'">
              <option value="sim">Sim</option>
              <option value="não">Não</option>
            </template>
            <option v-for="option in field.options" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
          <div
            v-else-if="field.type === 'number' || field.type === 'date'"
            class="flex flex-wrap gap-2"
          >
            <input
              :id="`filtro-${field.key}`"
              v-model="filters[field.key]"
              :type="field.type === 'number' ? 'number' : 'date'"
              :aria-label="`${field.label}: mínimo`"
              :class="fieldClass"
            />
            <input
              :id="`filtro-${field.key}-max`"
              v-model="filters[field.key + MAX_SUFFIX]"
              :type="field.type === 'number' ? 'number' : 'date'"
              :aria-label="`${field.label}: máximo`"
              :class="fieldClass"
            />
          </div>
          <input
            v-else
            :id="`filtro-${field.key}`"
            v-model="filters[field.key]"
            type="search"
            placeholder="Contém"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label for="itens-ordem" class="text-sm font-medium">Ordenar por</label>
          <select id="itens-ordem" v-model="sort.key" :class="fieldClass">
            <option value="">Ordem padrão</option>
            <option value="title">Título</option>
            <option v-for="field in sortFields" :key="field.key" :value="field.key">
              {{ field.label }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="itens-direcao" class="text-sm font-medium">Direção</label>
          <select id="itens-direcao" v-model="sort.dir" :class="fieldClass" :disabled="!sort.key">
            <option value="asc">Crescente</option>
            <option value="desc">Decrescente</option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="itens-agrupar" class="text-sm font-medium">Agrupar por</label>
          <select id="itens-agrupar" v-model="groupKey" :class="fieldClass">
            <option value="">Sem agrupamento</option>
            <option v-for="field in groupFields" :key="field.key" :value="field.key">
              {{ field.label }}
            </option>
          </select>
        </div>
      </div>
    </details>

    <div
      v-if="view !== 'estatisticas' && visibleItems.length > shown"
      class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
    >
      <p>Mostrando {{ shown }} de {{ visibleItems.length }} itens.</p>
      <Button variant="outline" size="sm" @click="shown += PAGE_SIZE">Mostrar mais</Button>
    </div>
    <Skeleton v-if="!organization.loaded.items && !organization.error" label="Carregando itens…" />
    <p v-else-if="visibleItems.length === 0" :class="emptyClass">
      {{ showTrash ? 'A lixeira desta coleção está vazia.' : emptyText }}
    </p>
    <CollectionStats
      v-else-if="view === 'estatisticas'"
      :items="visibleItems"
      :fields="collection.fields"
    />
    <div
      v-else-if="view === 'tabela'"
      tabindex="0"
      role="region"
      aria-label="Tabela de itens"
      class="relative overflow-x-auto"
    >
      <table class="w-full min-w-[32rem] text-left text-sm">
        <caption class="sr-only">
          Itens de
          {{
            collection.name
          }}
        </caption>
        <thead class="bg-muted/50">
          <tr>
            <th scope="col" class="px-3 py-2 font-medium">Título</th>
            <th
              v-for="field in collection.fields"
              :key="field.key"
              scope="col"
              class="px-3 py-2 font-medium"
            >
              {{ field.label }}
            </th>
            <th scope="col" class="px-3 py-2"><span class="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody v-for="group in pagedGroups" :key="group.label">
          <tr v-if="groupKey" class="border-t border-border bg-muted/30">
            <th
              scope="colgroup"
              :colspan="collection.fields.length + 2"
              class="px-3 py-2 text-left text-sm font-semibold"
            >
              {{ group.label }} ({{ group.total }})
            </th>
          </tr>
          <tr v-for="item in group.items" :key="item.id" class="border-t border-border align-top">
            <th scope="row" class="max-w-xs break-words px-3 py-2 font-medium">
              <p>{{ item.title }}</p>
              <DiscogsCredit v-if="item.discogsId" :id="item.discogsId" />
            </th>
            <td v-for="field in collection.fields" :key="field.key" class="break-words px-3 py-2">
              {{ shownText(field, item.values[field.key]) || '—' }}
            </td>
            <td class="whitespace-nowrap px-3 py-2">
              <CollectionItemActions
                v-if="canEdit"
                :item="item"
                :show-trash="showTrash"
                :disabled="organization.isBusy || !organization.workspaceReady"
                @edit="sheet?.open(item)"
                @trash="trash(item)"
                @restore="restore(item)"
              />
              <ReaderAttachments v-else :item="item" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else-if="view === 'lista'" class="space-y-4">
      <section
        v-for="group in pagedGroups"
        :key="group.label"
        class="space-y-2"
        :aria-label="group.label || 'Itens'"
      >
        <h3 v-if="groupKey" class="text-sm font-semibold">{{ group.label }} ({{ group.total }})</h3>
        <ul :class="ruledListClass">
          <li
            v-for="item in group.items"
            :key="item.id"
            class="flex flex-wrap items-start justify-between gap-2 px-3 py-2"
          >
            <div class="min-w-0">
              <p class="break-words font-medium">{{ item.title }}</p>
              <p v-if="summaryOf(item)" class="break-words text-sm text-muted-foreground">
                {{ summaryOf(item) }}
              </p>
              <DiscogsCredit v-if="item.discogsId" :id="item.discogsId" />
            </div>
            <CollectionItemActions
              v-if="canEdit"
              :item="item"
              :show-trash="showTrash"
              :disabled="organization.isBusy || !organization.workspaceReady"
              @edit="sheet?.open(item)"
              @trash="trash(item)"
              @restore="restore(item)"
            />
            <ReaderAttachments v-else :item="item" />
          </li>
        </ul>
      </section>
    </div>

    <div v-else class="space-y-4">
      <section
        v-for="group in pagedGroups"
        :key="group.label"
        class="space-y-2"
        :aria-label="group.label || 'Itens'"
      >
        <h3 v-if="groupKey" class="text-sm font-semibold">{{ group.label }} ({{ group.total }})</h3>
        <ul class="grid gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="item in group.items" :key="item.id" class="flex min-w-0 flex-col gap-2">
            <template v-if="hasImageField || item.photos.length > 0">
              <AttachmentThumb
                v-for="thumb in thumbsOf(item, collection.fields)"
                :key="thumb.id"
                :attachment="thumb"
              />
              <div
                v-if="thumbsOf(item, collection.fields).length === 0"
                class="h-32 rounded-md bg-muted"
                aria-hidden="true"
              />
            </template>
            <div class="min-w-0">
              <p class="break-words font-medium">{{ item.title }}</p>
              <p v-if="summaryOf(item)" class="break-words text-sm text-muted-foreground">
                {{ summaryOf(item) }}
              </p>
              <DiscogsCredit v-if="item.discogsId" :id="item.discogsId" />
            </div>
            <CollectionItemActions
              v-if="canEdit"
              :item="item"
              :show-trash="showTrash"
              :disabled="organization.isBusy || !organization.workspaceReady"
              @edit="sheet?.open(item)"
              @trash="trash(item)"
              @restore="restore(item)"
            />
            <ReaderAttachments v-else :item="item" />
          </li>
        </ul>
      </section>
    </div>

    <ItemSheet
      ref="sheet"
      :collection="collection"
      :collections="collections"
      :workspace-id="workspaceId"
      :can-edit="canEdit"
    />
    <FormSheet
      :open="transferring"
      :title="canEdit ? 'Importar e exportar' : 'Exportar'"
      :busy="organization.isBusy"
      @dismiss="transferring = false"
    >
      <CollectionIoPanel :collection="collection" :active-items="activeItems" :can-edit="canEdit" />
    </FormSheet>
  </section>
</template>
