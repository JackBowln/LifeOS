<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { TRIP_PLACE_MAX, TRIP_TITLE_MAX, type Trip, type TripItem } from '@lifeos/contracts'
import {
  centsToAmountText,
  limitText,
  limitUsage,
  parseAmountToCents,
} from '@/core/finance/finance.logic'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import RecordLinks from '@/core/links/RecordLinks.vue'
import { itineraryOf, plannedCents, type ItineraryDay } from '@/core/travel/travel.logic'
import { useTravelStore } from '@/core/travel/travel.store'
import TrashList from '@/core/ui/TrashList.vue'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { formatMoney } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import LimitList from '@/shared/ui/LimitList.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, ruledListClass } from '@/shared/ui/section.variants'
import DayRoute from './DayRoute.vue'

/** Roteiro por dia e custos previstos de uma viagem (ADR-127). */
const props = defineProps<{ trip: Trip; canWrite: boolean }>()
const store = useTravelStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const uid = useId()

const money = (cents: number) => formatMoney(cents, props.trip.currency, preferences.prefs.locale)

const days = computed(() => itineraryOf(props.trip, store.items))
const trashed = computed(() =>
  store.items.filter((item) => item.tripId === props.trip.id && item.state === 'deleted'),
)
/** Só dia com data: sem ela, a ordem dos itens não diz nada sobre o trajeto. */
const hasRoute = (day: ItineraryDay) =>
  env.maps && day.date !== null && day.items.some((item) => item.place.trim())
const routeDay = ref<string | null>(null)
const planned = computed(() => plannedCents(props.trip.id, store.items))
const budgetRows = computed(() => {
  const limit = props.trip.budgetCents
  if (limit === null) return []
  return [
    {
      id: props.trip.id,
      label: 'Custos previstos',
      value: `${money(planned.value)} de ${money(limit)}`,
      ...limitUsage(planned.value, limit),
      note: limitText(planned.value, limit, money),
    },
  ]
})

const editing = ref<TripItem | null>(null)
const title = ref('')
const date = ref('')
const time = ref('')
const place = ref('')
const cost = ref('')
const formError = ref<string | null>(null)
const { open, dirty, dismiss, show, offline } = useDraftSheet(() => [
  title.value,
  date.value,
  time.value,
  place.value,
  cost.value,
])

/** Em item novo, mantém o dia do último: planejar vários no mesmo dia é o caso comum. */
function write(item: TripItem | null = null): void {
  editing.value = item
  title.value = item?.title ?? ''
  if (item) date.value = item.date ?? ''
  time.value = item?.time ?? ''
  place.value = item?.place ?? ''
  cost.value = item?.costCents == null ? '' : centsToAmountText(item.costCents)
  formError.value = null
  show()
}

async function save(): Promise<void> {
  formError.value = null
  const costCents = cost.value.trim() ? parseAmountToCents(cost.value) : null
  if (cost.value.trim() && !costCents) {
    formError.value = 'Informe o custo, como 25 ou 25,90, ou deixe vazio.'
    return
  }
  // O item pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = store.items.find((item) => item.id === editing.value?.id) ?? null
  const ok = await store.saveItem(current, {
    tripId: props.trip.id,
    title: title.value,
    date: date.value || null,
    time: time.value || null,
    place: place.value,
    costCents,
  })
  if (!ok) {
    formError.value = store.actionError
    return
  }
  open.value = false
  toast.show({ text: current ? 'Item salvo.' : 'Item adicionado ao roteiro.' })
}

async function remove(item: TripItem): Promise<void> {
  await toast.removeWithUndo(item, {
    store,
    list: () => store.items,
    remove: () => store.setState('tripItems', item, 'deleted'),
    restore: (latest) => store.setState('tripItems', latest, 'active'),
    removed: `${item.title}: fora do roteiro.`,
    restored: `${item.title}: de volta ao roteiro.`,
  })
}
</script>

<template>
  <div class="space-y-6">
    <p v-if="trip.notes" class="text-sm whitespace-pre-wrap wrap-anywhere">{{ trip.notes }}</p>

    <section :aria-labelledby="`${uid}-orcamento`" class="space-y-2">
      <h4 :id="`${uid}-orcamento`" class="text-sm font-semibold">Orçamento</h4>
      <LimitList v-if="budgetRows.length" :rows="budgetRows" :can-remove="false" disabled />
      <p v-else class="text-sm">
        Custos previstos: {{ money(planned) }}.
        <span class="text-muted-foreground">Esta viagem não tem orçamento definido.</span>
      </p>
    </section>

    <section :aria-labelledby="`${uid}-roteiro`" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h4 :id="`${uid}-roteiro`" class="text-sm font-semibold">Roteiro</h4>
        <Button
          v-if="canWrite"
          variant="outline"
          size="sm"
          :aria-label="`Novo item no roteiro de ${trip.title}`"
          @click="write()"
        >
          Novo item
        </Button>
      </div>
      <p v-if="days.length === 0" :class="emptyClass">Nada no roteiro ainda.</p>
      <div v-for="day in days" :key="day.date ?? 'sem-dia'" class="space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h5 class="text-sm font-medium">{{ day.label }}</h5>
          <Button
            v-if="hasRoute(day)"
            variant="ghost"
            size="sm"
            :aria-expanded="routeDay === day.date"
            :aria-label="`Mapa e tempos de ${day.label}`"
            @click="routeDay = routeDay === day.date ? null : day.date"
          >
            {{ routeDay === day.date ? 'Fechar mapa' : 'Mapa e tempos' }}
          </Button>
        </div>
        <ul :aria-label="day.label" :class="ruledListClass" class="text-sm">
          <li
            v-for="item in day.items"
            :key="item.id"
            class="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <div class="min-w-0 wrap-anywhere">
              <span v-if="item.time" class="mr-2 tabular-nums">{{ item.time }}</span>
              <span class="font-medium">{{ item.title }}</span>
              <span v-if="item.place" class="block text-xs text-muted-foreground">{{
                item.place
              }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span v-if="item.costCents !== null" class="tabular-nums">{{
                money(item.costCents)
              }}</span>
              <template v-if="canWrite">
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`Editar: ${item.title}`"
                  :disabled="store.isBusy"
                  @click="write(item)"
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`Excluir: ${item.title}`"
                  :disabled="store.isBusy"
                  @click="remove(item)"
                >
                  Excluir
                </Button>
              </template>
            </div>
          </li>
        </ul>
        <DayRoute
          v-if="hasRoute(day) && routeDay === day.date"
          :items="day.items"
          :destination="trip.destination"
        />
      </div>
      <TrashList
        title="Lixeira do roteiro"
        :items="trashed"
        :label="(item) => item.title"
        :store="store"
        :restore="(item) => store.setState('tripItems', item, 'active')"
        :can-restore="canWrite"
        :busy="store.isBusy"
      />
    </section>

    <RecordLinks
      :record="{ kind: 'trips', id: trip.id }"
      :title="trip.title"
      :can-edit="canWrite"
    />

    <FormSheet
      v-if="canWrite"
      :open="open"
      :title="editing ? 'Editar item do roteiro' : 'Novo item do roteiro'"
      :submit-label="editing ? 'Salvar item' : 'Adicionar ao roteiro'"
      :dirty="dirty"
      :busy="store.isBusy"
      :offline="offline"
      :error="formError"
      @dismiss="dismiss"
      @submit="save"
    >
      <p class="text-sm text-muted-foreground wrap-anywhere">{{ trip.title }}</p>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1">
          <label :for="`${uid}-titulo`" class="text-sm font-medium">O que está planejado</label>
          <input
            :id="`${uid}-titulo`"
            v-model="title"
            type="text"
            :maxlength="TRIP_TITLE_MAX"
            placeholder="Ex.: voo, museu, jantar"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label :for="`${uid}-local`" class="text-sm font-medium">Local (opcional)</label>
          <input
            :id="`${uid}-local`"
            v-model="place"
            type="text"
            :maxlength="TRIP_PLACE_MAX"
            :class="fieldClass"
          />
        </div>
        <div class="grid min-w-0 grid-cols-2 gap-3">
          <div class="min-w-0 space-y-1">
            <label :for="`${uid}-dia`" class="text-sm font-medium">Dia (opcional)</label>
            <input
              :id="`${uid}-dia`"
              v-model="date"
              type="date"
              :min="trip.startDate"
              :max="trip.endDate"
              :class="fieldClass"
            />
          </div>
          <div class="min-w-0 space-y-1">
            <label :for="`${uid}-hora`" class="text-sm font-medium">Hora (opcional)</label>
            <input :id="`${uid}-hora`" v-model="time" type="time" :class="fieldClass" />
          </div>
        </div>
        <div class="space-y-1">
          <label :for="`${uid}-custo`" class="text-sm font-medium">
            Custo previsto em {{ trip.currency }} (opcional)
          </label>
          <input
            :id="`${uid}-custo`"
            v-model="cost"
            type="text"
            inputmode="decimal"
            placeholder="0,00"
            :class="fieldClass"
          />
        </div>
      </div>
    </FormSheet>
  </div>
</template>
