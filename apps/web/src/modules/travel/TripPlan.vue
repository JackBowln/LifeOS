<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef } from 'vue'
import { TRIP_PLACE_MAX, TRIP_TITLE_MAX, type Trip, type TripItem } from '@lifeos/contracts'
import {
  centsToAmountText,
  limitText,
  limitUsage,
  parseAmountToCents,
} from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { itineraryOf, plannedCents } from '@/core/travel/travel.logic'
import { useTravelStore } from '@/core/travel/travel.store'
import { formatMoney } from '@/shared/lib/format'
import { useFormLock } from '@/shared/lib/useFormLock'
import Button from '@/shared/ui/Button.vue'
import LimitList from '@/shared/ui/LimitList.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, ruledListClass } from '@/shared/ui/section.variants'

/** Roteiro por dia e custos previstos de uma viagem (ADR-127). */
const props = defineProps<{ trip: Trip; canWrite: boolean }>()
const store = useTravelStore()
const preferences = usePreferencesStore()
const uid = useId()
const { locked, whileLocked } = useFormLock()

const money = (cents: number) => formatMoney(cents, props.trip.currency, preferences.prefs.locale)

const days = computed(() => itineraryOf(props.trip, store.items))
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
const removed = ref<TripItem | null>(null)
const title = ref('')
const date = ref('')
const time = ref('')
const place = ref('')
const cost = ref('')
const message = ref<string | null>(null)
const problem = ref<string | null>(null)
const titleInput = useTemplateRef<HTMLInputElement>('titleInput')

function finish(ok: boolean, done: string): void {
  message.value = ok ? done : null
  problem.value = ok ? null : store.actionError
  removed.value = null
}

/** Mantém o dia: planejar vários itens do mesmo dia é o caso comum. */
function reset(): void {
  editing.value = null
  title.value = ''
  time.value = ''
  place.value = ''
  cost.value = ''
}

async function save(): Promise<void> {
  const costCents = cost.value.trim() ? parseAmountToCents(cost.value) : null
  if (cost.value.trim() && !costCents) {
    message.value = null
    problem.value = 'Informe o custo, como 25 ou 25,90, ou deixe vazio.'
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
  finish(ok, current ? 'Item salvo.' : 'Item adicionado ao roteiro.')
  if (ok) reset()
}

async function edit(item: TripItem): Promise<void> {
  editing.value = item
  title.value = item.title
  date.value = item.date ?? ''
  time.value = item.time ?? ''
  place.value = item.place
  cost.value = item.costCents === null ? '' : centsToAmountText(item.costCents)
  message.value = null
  problem.value = null
  await nextTick()
  titleInput.value?.focus()
}

async function remove(item: TripItem): Promise<void> {
  const ok = await store.setState('tripItems', item, 'deleted')
  finish(ok, `${item.title}: fora do roteiro.`)
  if (!ok) return
  removed.value = item
  if (editing.value?.id === item.id) reset()
}

async function restore(): Promise<void> {
  const current = store.items.find((item) => item.id === removed.value?.id)
  if (!current) return
  const ok = await store.setState('tripItems', current, 'active')
  finish(ok, `${current.title}: de volta ao roteiro.`)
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
      <h4 :id="`${uid}-roteiro`" class="text-sm font-semibold">Roteiro</h4>
      <p v-if="days.length === 0" :class="emptyClass">Nada no roteiro ainda.</p>
      <div v-for="day in days" :key="day.date ?? 'sem-dia'" class="space-y-1">
        <h5 class="text-sm font-medium">{{ day.label }}</h5>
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
                  @click="edit(item)"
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
      </div>
    </section>

    <template v-if="canWrite">
      <form
        :aria-label="`Item do roteiro de ${trip.title}`"
        novalidate
        @submit.prevent="whileLocked(save)"
      >
        <fieldset :disabled="locked" class="grid min-w-0 gap-3 sm:grid-cols-2">
          <div class="space-y-1">
            <label :for="`${uid}-titulo`" class="text-sm font-medium">O que está planejado</label>
            <input
              :id="`${uid}-titulo`"
              ref="titleInput"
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
          <div class="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" size="sm">
              {{ editing ? 'Salvar item' : 'Adicionar ao roteiro' }}
            </Button>
            <Button v-if="editing" variant="ghost" size="sm" @click="reset">Desistir</Button>
          </div>
        </fieldset>
      </form>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <div v-if="message" class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <p role="status">{{ message }}</p>
        <Button
          v-if="removed"
          variant="outline"
          size="sm"
          :disabled="store.isBusy"
          @click="restore"
        >
          Desfazer
        </Button>
      </div>
    </template>
  </div>
</template>
