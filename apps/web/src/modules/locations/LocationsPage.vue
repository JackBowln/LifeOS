<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { Plus } from 'lucide-vue-next'
import { TRAVEL_MODES, type Place, type TravelMode, type TravelRoute } from '@lifeos/contracts'
import { travelTime } from '@/core/integrations/integrations.api'
import { MODE_LABEL, routeText } from '@/core/maps/maps.logic'
import RouteCredit from '@/core/maps/RouteCredit.vue'
import { usePlacesStore } from '@/core/maps/places.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import TrashList from '@/core/ui/TrashList.vue'
import { useToastStore } from '@/core/ui/toast.store'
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
import PlaceSheet from './PlaceSheet.vue'

/** Locais do espaço ativo, no mapa e com o tempo entre eles (ADR-144). */
const PlacesMap = defineAsyncComponent(() => import('@/core/maps/PlacesMap.vue'))
const spaces = useSpacesStore()
const store = usePlacesStore()
const toast = useToastStore()
const canWrite = computed(() => ['owner', 'editor'].includes(spaces.activeSpace?.role ?? ''))
const sheet = useTemplateRef('sheet')

const places = computed(() =>
  store.places
    .filter((place) => place.state === 'active')
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
)
const trashed = computed(() => store.places.filter((place) => place.state === 'deleted'))
const mapOpen = ref(false)
const points = computed(() =>
  places.value.map(({ id, name, lat, lng }) => ({ id, title: name, lat, lng })),
)

const fromId = ref('')
const toId = ref('')
const mode = ref<TravelMode>('carro')
const from = computed(() => places.value.find(({ id }) => id === fromId.value))
const to = computed(() => places.value.find(({ id }) => id === toId.value))
/** Ausente: ainda não perguntou. O serviço responde com a rota ou com "não há" (nula). */
const answer = shallowRef<{ route: TravelRoute | null } | null>(null)
const calculating = ref(false)
const problem = ref<string | null>(null)
let request = 0

function forgetAnswer(): void {
  request += 1
  calculating.value = false
  answer.value = null
  problem.value = null
}
// Um tempo só vale para os pontos e o modo com que foi pedido.
watch([() => from.value?.version, () => to.value?.version, fromId, toId, mode], forgetAnswer)

watch(
  () => spaces.activeSpace?.id ?? null,
  (id) => {
    mapOpen.value = false
    fromId.value = ''
    toId.value = ''
    if (id) store.start(id)
    else store.stop()
  },
  { immediate: true },
)

async function calculate(): Promise<void> {
  forgetAnswer()
  if (!from.value || !to.value || from.value.id === to.value.id) {
    problem.value = 'Escolha dois locais diferentes.'
    return
  }
  const mine = request
  calculating.value = true
  const point = ({ lat, lng }: Place) => ({ lat, lng })
  try {
    const route = await travelTime({
      mode: mode.value,
      from: point(from.value),
      to: point(to.value),
    })
    if (mine === request) answer.value = { route }
  } catch (cause) {
    if (mine === request) problem.value = (cause as Error).message
  } finally {
    if (mine === request) calculating.value = false
  }
}

async function remove(place: Place): Promise<void> {
  await toast.removeWithUndo(place, {
    store,
    list: () => store.places,
    remove: () => store.setState(place, 'deleted'),
    restore: (latest) => store.setState(latest, 'active'),
    removed: `${place.name}: excluído.`,
    restored: `${place.name}: restaurado.`,
  })
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Locais e mapas"
      description="Endereços salvos e tempo de deslocamento. Quem participa do espaço ativo vê os locais dele."
    >
      <template v-if="canWrite" #actions>
        <Button size="sm" :disabled="!store.loaded" @click="sheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Novo local
        </Button>
      </template>
    </PageHeader>
    <p v-if="spaces.activeSpace && !canWrite" class="text-sm text-muted-foreground">
      Seu papel neste espaço é de leitor: você vê os locais, mas não altera.
    </p>
    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="locais-lista" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="locais-lista" :class="sectionTitleClass">Locais ({{ places.length }})</h2>
        <Button
          v-if="places.length"
          variant="outline"
          size="sm"
          :aria-expanded="mapOpen"
          @click="mapOpen = !mapOpen"
        >
          {{ mapOpen ? 'Fechar mapa' : 'Ver no mapa' }}
        </Button>
      </div>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando locais…" />
      <p v-else-if="places.length === 0" :class="emptyClass">
        {{
          canWrite
            ? 'Nenhum local salvo. Toque em Novo local para guardar o primeiro.'
            : 'Nenhum local salvo.'
        }}
      </p>
      <template v-else>
        <PlacesMap v-if="mapOpen" label="Mapa dos locais" :points="points" />
        <ul aria-label="Locais" :class="ruledListClass">
          <li
            v-for="place in places"
            :key="place.id"
            class="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <div class="min-w-0 wrap-anywhere">
              <h3 class="font-medium">{{ place.name }}</h3>
              <p class="text-sm text-muted-foreground">{{ place.address }}</p>
            </div>
            <div v-if="canWrite" class="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Editar local ${place.name}`"
                :disabled="store.isBusy"
                @click="sheet?.open(place)"
              >
                Editar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Excluir local ${place.name}`"
                :disabled="store.isBusy"
                @click="remove(place)"
              >
                Excluir
              </Button>
            </div>
          </li>
        </ul>
      </template>
      <TrashList
        title="Lixeira de locais"
        :items="trashed"
        :label="(place) => place.name"
        :store="store"
        :restore="(place) => store.setState(place, 'active')"
        :can-restore="canWrite"
        :busy="store.isBusy"
      />
    </section>

    <section
      v-if="places.length > 1"
      aria-labelledby="locais-tempo"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="locais-tempo" :class="sectionTitleClass">Tempo de deslocamento</h2>
      <form class="grid gap-3 sm:grid-cols-3" novalidate @submit.prevent="calculate">
        <div class="space-y-1">
          <label for="locais-de" class="text-sm font-medium">De</label>
          <select id="locais-de" v-model="fromId" :class="fieldClass">
            <option value="" disabled>Escolha</option>
            <option v-for="place in places" :key="place.id" :value="place.id">
              {{ place.name }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="locais-para" class="text-sm font-medium">Para</label>
          <select id="locais-para" v-model="toId" :class="fieldClass">
            <option value="" disabled>Escolha</option>
            <option v-for="place in places" :key="place.id" :value="place.id">
              {{ place.name }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="locais-modo" class="text-sm font-medium">Como</label>
          <select id="locais-modo" v-model="mode" :class="fieldClass">
            <option v-for="option in TRAVEL_MODES" :key="option" :value="option">
              {{ MODE_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="sm:col-span-3">
          <Button type="submit" :busy="calculating">Calcular tempo</Button>
        </div>
      </form>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <div role="status">
        <p v-if="answer" class="text-sm">
          {{ MODE_LABEL[mode] }}: <strong>{{ routeText(answer.route) }}</strong>
        </p>
      </div>
      <template v-if="answer">
        <p v-if="answer.route" class="text-xs text-muted-foreground">
          Estimativa sem o trânsito do momento.
        </p>
        <RouteCredit />
      </template>
    </section>

    <PlaceSheet ref="sheet" />
  </div>
</template>
