<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MIND_MAP_TITLE_MAX, type MindMap } from '@lifeos/contracts'
import { useMindMapsStore } from '@/core/mindmaps/mindmaps.store'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { ExpectedError } from '@/core/work/work.repo'
import { ValidationError } from '@/core/work/work.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useFormLock } from '@/shared/lib/useFormLock'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import MapEditor from './MapEditor.vue'

/** Mapas mentais do espaço ativo (ADR-128). O mapa aberto fica no endereço, em ?mapa=. */
const spaces = useSpacesStore()
const toast = useToastStore()
const store = useMindMapsStore()
const route = useRoute()
const router = useRouter()
const canWrite = computed(() => ['owner', 'editor'].includes(spaces.activeSpace?.role ?? ''))

watch(
  () => spaces.activeSpace?.id ?? null,
  (id) => {
    if (id) store.start(id)
    else store.stop()
  },
  { immediate: true },
)

const openMap = computed(() =>
  store.maps.find((map) => map.id === route.query['mapa'] && map.state === 'active'),
)
function open(id: string | undefined): Promise<unknown> {
  return router.push({ query: { ...route.query, mapa: id } })
}

const view = ref<'active' | 'deleted'>('active')
const visible = computed(() => byUpdatedDesc(store.maps.filter((map) => map.state === view.value)))

const { locked, whileLocked } = useFormLock()
const title = ref('')
const message = ref<string | null>(null)
const problem = ref<string | null>(null)

const errorText = (cause: unknown) =>
  cause instanceof ValidationError || cause instanceof ExpectedError
    ? cause.message
    : 'Não foi possível concluir agora.'

async function run(action: () => Promise<unknown>, done: string | null): Promise<void> {
  message.value = null
  problem.value = null
  try {
    await action()
    message.value = done
  } catch (cause) {
    problem.value = errorText(cause)
  }
}

const create = () =>
  run(async () => {
    const id = await store.create({ title: title.value, nodes: [], edges: [] })
    title.value = ''
    await open(id)
  }, null)

const restore = (map: MindMap) =>
  run(() => store.setState(map, 'active'), `${map.title}: restaurado.`)

async function trash(map: MindMap): Promise<void> {
  message.value = null
  problem.value = null
  const failure = { actionError: null as string | null }
  const save = async (record: MindMap, state: 'active' | 'deleted') => {
    try {
      await store.setState(record, state)
      return true
    } catch (cause) {
      failure.actionError = errorText(cause)
      return false
    }
  }
  await toast.removeWithUndo(map, {
    store: failure,
    list: () => store.maps,
    remove: () => save(map, 'deleted'),
    restore: (latest) => save(latest, 'active'),
    removed: `${map.title}: na lixeira.`,
    restored: `${map.title}: restaurado.`,
  })
}

const countText = (map: MindMap) =>
  map.nodes.length === 1 ? '1 ideia' : `${map.nodes.length} ideias`
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Mapas mentais"
      description="Ideias ligadas entre si, em desenho ou em lista. Quem participa do espaço ativo vê os mapas dele."
    />
    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <MapEditor
      v-if="openMap"
      :key="openMap.id"
      :map="openMap"
      :can-write="canWrite"
      @close="open(undefined)"
    />

    <section v-else aria-labelledby="mapas-lista" :class="sectionClass" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="mapas-lista" :class="sectionTitleClass">
          {{ view === 'active' ? 'Mapas' : 'Lixeira' }} ({{ visible.length }})
        </h2>
        <Button
          variant="ghost"
          size="sm"
          :aria-pressed="view === 'deleted'"
          @click="view = view === 'deleted' ? 'active' : 'deleted'"
        >
          Lixeira
        </Button>
      </div>

      <form v-if="canWrite && view === 'active'" novalidate @submit.prevent="whileLocked(create)">
        <fieldset :disabled="locked" class="min-w-0 space-y-1">
          <label for="mapas-nome" class="text-sm font-medium">Nome do novo mapa</label>
          <div class="flex max-w-xl gap-2">
            <input
              id="mapas-nome"
              v-model="title"
              type="text"
              :maxlength="MIND_MAP_TITLE_MAX"
              :class="fieldClass"
              class="min-w-0"
            />
            <Button type="submit">Criar mapa</Button>
          </div>
        </fieldset>
      </form>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>

      <Skeleton v-if="!store.loaded && !store.error" label="Carregando mapas…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{ view === 'active' ? 'Nenhum mapa ainda.' : 'A lixeira está vazia.' }}
      </p>
      <ul v-else aria-label="Mapas" :class="ruledListClass">
        <li
          v-for="map in visible"
          :key="map.id"
          class="flex flex-wrap items-center justify-between gap-2 py-3"
        >
          <div class="min-w-0 wrap-anywhere">
            <h3 class="font-medium">{{ map.title }}</h3>
            <p class="text-sm text-muted-foreground">{{ countText(map) }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              v-if="view === 'active'"
              variant="outline"
              size="sm"
              :aria-label="`Abrir mapa ${map.title}`"
              @click="open(map.id)"
            >
              Abrir
            </Button>
            <Button
              v-if="canWrite"
              variant="ghost"
              size="sm"
              :aria-label="
                view === 'active'
                  ? `Mover mapa para a lixeira: ${map.title}`
                  : `Restaurar mapa ${map.title}`
              "
              @click="view === 'active' ? trash(map) : restore(map)"
            >
              {{ view === 'active' ? 'Lixeira' : 'Restaurar' }}
            </Button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
