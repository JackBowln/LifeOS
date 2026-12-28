<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, useId, watch } from 'vue'
import {
  TRAVEL_MODES,
  type PlaceMatch,
  type TravelMode,
  type TravelRoute,
  type TripItem,
} from '@lifeos/contracts'
import { searchPlaces, travelTime } from '@/core/integrations/integrations.api'
import {
  foundStops,
  legsOf,
  MODE_LABEL,
  routeText,
  searchTextOf,
  type FoundStop,
  type Stop,
} from '@/core/maps/maps.logic'
import RouteCredit from '@/core/maps/RouteCredit.vue'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Mapa de um dia do roteiro e o tempo entre um item e o seguinte (ADR-144). */
const props = defineProps<{ items: TripItem[]; destination: string }>()
const PlacesMap = defineAsyncComponent(() => import('@/core/maps/PlacesMap.vue'))
const uid = useId()

const mode = ref<TravelMode>('carro')
const stops = shallowRef<Stop[] | null>(null)
const legs = shallowRef<{ from: FoundStop; to: FoundStop; route: TravelRoute | null }[]>([])
const loading = ref(false)
const problem = ref<string | null>(null)
/** Endereços já procurados nesta tela: trocar o modo não gasta outra consulta. */
const known = new Map<string, PlaceMatch | null>()
let request = 0

const wanted = computed(() =>
  props.items
    .filter((item) => item.place.trim())
    .map((item) => ({
      id: item.id,
      title: item.title,
      text: searchTextOf(item.place.trim(), props.destination),
    })),
)
const points = computed(() =>
  foundStops(stops.value ?? []).map(({ id, title, match }) => ({
    id,
    title: `${title}: ${match.address}`,
    lat: match.lat,
    lng: match.lng,
  })),
)
const missing = computed(() => (stops.value ?? []).filter((stop) => !stop.match))

async function load(): Promise<void> {
  request += 1
  const mine = request
  loading.value = true
  problem.value = null
  legs.value = []
  try {
    const texts = [...new Set(wanted.value.map(({ text }) => text))].filter(
      (text) => text.length >= 3 && !known.has(text),
    )
    await Promise.all(
      texts.map(async (text) => known.set(text, (await searchPlaces(text))[0] ?? null)),
    )
    if (mine !== request) return
    const found = wanted.value.map(({ id, title, text }) => ({
      id,
      title,
      match: known.get(text) ?? null,
    }))
    stops.value = found
    const timed = await Promise.all(
      legsOf(found).map(async ({ from, to }) => ({
        from,
        to,
        route: await travelTime({
          mode: mode.value,
          from: { lat: from.match.lat, lng: from.match.lng },
          to: { lat: to.match.lat, lng: to.match.lng },
        }),
      })),
    )
    if (mine === request) legs.value = timed
  } catch (cause) {
    if (mine === request) problem.value = (cause as Error).message
  } finally {
    if (mine === request) loading.value = false
  }
}
// Mudou um local, a ordem do dia ou o modo: os tempos de antes já não valem.
watch([() => JSON.stringify(wanted.value), mode], load, { immediate: true })
</script>

<template>
  <div class="space-y-3 pb-2">
    <div class="max-w-48 space-y-1">
      <label :for="`${uid}-modo`" class="text-sm font-medium">Como</label>
      <select :id="`${uid}-modo`" v-model="mode" :class="fieldClass">
        <option v-for="option in TRAVEL_MODES" :key="option" :value="option">
          {{ MODE_LABEL[option] }}
        </option>
      </select>
    </div>
    <PlacesMap v-if="points.length" label="Mapa do dia" :points="points" />
    <p v-if="missing.length" class="text-sm">
      Endereço não encontrado: {{ missing.map(({ title }) => title).join(', ') }}.
    </p>
    <div role="status" class="text-sm">
      <p v-if="loading" class="text-muted-foreground">Consultando o openrouteservice…</p>
    </div>
    <div v-if="problem" class="flex flex-wrap items-center gap-2">
      <p role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <Button variant="outline" size="sm" @click="load">Tentar de novo</Button>
    </div>
    <template v-if="legs.length">
      <ul aria-label="Tempo entre os locais" class="space-y-1 text-sm">
        <li v-for="leg in legs" :key="leg.to.id" class="wrap-anywhere">
          De {{ leg.from.title }} até {{ leg.to.title }}:
          <strong>{{ routeText(leg.route) }}</strong>
        </li>
      </ul>
      <p class="text-xs text-muted-foreground">Estimativa sem o trânsito do momento.</p>
    </template>
    <RouteCredit v-if="points.length" />
    <p class="text-xs text-muted-foreground">
      Confira os endereços: vale o primeiro resultado para o local e o destino da viagem.
    </p>
  </div>
</template>
