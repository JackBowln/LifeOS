<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { TRIP_NOTES_MAX, TRIP_PLACE_MAX, TRIP_TITLE_MAX, type Trip } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { centsToAmountText, parseAmountToCents } from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { periodText } from '@/core/schedule/schedule.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { tripsByTime, whenText } from '@/core/travel/travel.logic'
import { useTravelStore } from '@/core/travel/travel.store'
import { todayIn } from '@/core/work/work.logic'
import { useToastStore } from '@/core/ui/toast.store'
import { useFormLock } from '@/shared/lib/useFormLock'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import TripPlan from './TripPlan.vue'

/** Viagens do espaço ativo (ADR-127): datas, destino, orçamento e roteiro por dia. */
const spaces = useSpacesStore()
const toast = useToastStore()
const store = useTravelStore()
const preferences = usePreferencesStore()
const today = computed(() => todayIn(preferences.prefs.timeZone || env.defaultTimeZone))
const canWrite = computed(() => ['owner', 'editor'].includes(spaces.activeSpace?.role ?? ''))

const VIEW_LABEL = { next: 'Próximas', past: 'Passadas', deleted: 'Lixeira' } as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('next')
const openId = ref<string | null>(null)
const visible = computed(() =>
  view.value === 'deleted'
    ? store.trips.filter((trip) => trip.state === 'deleted')
    : tripsByTime(store.trips, today.value)[view.value],
)

const currencyNames = new Intl.DisplayNames('pt-BR', { type: 'currency' })
const CURRENCIES = Intl.supportedValuesOf('currency')
  .map((code) => ({ code, name: currencyNames.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

const { locked, whileLocked } = useFormLock()
const editing = ref<Trip | null>(null)
const title = ref('')
const destination = ref('')
const startDate = ref('')
const endDate = ref('')
const currency = ref<string>(preferences.prefs.currency)
const budget = ref('')
const notes = ref('')
const titleInput = useTemplateRef<HTMLInputElement>('titleInput')

/** Cada mensagem aparece junto de onde a ação aconteceu. */
const notice = ref<{ place: 'form' | 'list'; text: string; failed: boolean } | null>(null)
function finish(place: 'form' | 'list', ok: boolean, done: string): void {
  notice.value = { place, text: ok ? done : (store.actionError ?? ''), failed: !ok }
}

function reset(): void {
  editing.value = null
  title.value = ''
  destination.value = ''
  startDate.value = ''
  endDate.value = ''
  currency.value = preferences.prefs.currency
  budget.value = ''
  notes.value = ''
}

// As viagens são do espaço ativo: trocar de espaço fecha o que estava aberto.
watch(
  () => spaces.activeSpace?.id ?? null,
  (id) => {
    openId.value = null
    notice.value = null
    if (editing.value) reset()
    if (id) store.start(id)
    else store.stop()
  },
  { immediate: true },
)

async function edit(trip: Trip): Promise<void> {
  editing.value = trip
  title.value = trip.title
  destination.value = trip.destination
  startDate.value = trip.startDate
  endDate.value = trip.endDate
  currency.value = trip.currency
  budget.value = trip.budgetCents === null ? '' : centsToAmountText(trip.budgetCents)
  notes.value = trip.notes
  notice.value = null
  await nextTick()
  titleInput.value?.focus()
}

async function save(): Promise<void> {
  const fail = (text: string) => (notice.value = { place: 'form', text, failed: true })
  if (!startDate.value) return void fail('Informe o dia da ida.')
  const budgetCents = budget.value.trim() ? parseAmountToCents(budget.value) : null
  if (budget.value.trim() && !budgetCents)
    return void fail('Informe o orçamento, como 800 ou 800,50, ou deixe vazio.')
  const current = store.trips.find((trip) => trip.id === editing.value?.id) ?? null
  const ok = await store.saveTrip(current, {
    title: title.value,
    destination: destination.value,
    startDate: startDate.value,
    endDate: endDate.value || startDate.value,
    currency: currency.value,
    budgetCents,
    notes: notes.value,
  })
  finish('form', ok, current ? 'Viagem salva.' : 'Viagem criada. Abra o roteiro na lista acima.')
  if (ok) reset()
}

async function setState(trip: Trip, state: 'active' | 'deleted'): Promise<void> {
  notice.value = null
  let ok: boolean
  if (state === 'deleted') {
    ok = await toast.removeWithUndo(trip, {
      store,
      list: () => store.trips,
      remove: () => store.setState('trips', trip, 'deleted'),
      restore: (latest) => store.setState('trips', latest, 'active'),
      removed: `${trip.title}: na lixeira.`,
      restored: `${trip.title}: restaurada.`,
    })
  } else {
    ok = await store.setState('trips', trip, state)
    finish('list', ok, `${trip.title}: restaurada.`)
  }
  if (ok && editing.value?.id === trip.id) reset()
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Viagens"
      description="Datas, locais, roteiro por dia e orçamento. Quem participa do espaço ativo vê as viagens dele."
    />
    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="viagens-lista" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="viagens-lista" :class="sectionTitleClass">
          {{ VIEW_LABEL[view] }} ({{ visible.length }})
        </h2>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Mostrar">
          <Button
            v-for="option in Object.keys(VIEW_LABEL) as View[]"
            :key="option"
            :variant="view === option ? 'default' : 'ghost'"
            size="sm"
            :aria-pressed="view === option"
            @click="view = option"
          >
            {{ VIEW_LABEL[option] }}
          </Button>
        </div>
      </div>
      <p
        v-if="notice?.place === 'list'"
        :role="notice.failed ? 'alert' : 'status'"
        class="text-sm"
        :class="notice.failed ? 'text-destructive' : 'text-muted-foreground'"
      >
        {{ notice.text }}
      </p>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando viagens…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{ view === 'next' ? 'Nenhuma viagem planejada.' : 'Nada por aqui.' }}
      </p>
      <ul v-else aria-label="Viagens" :class="ruledListClass">
        <li v-for="trip in visible" :key="trip.id" class="space-y-3 py-4">
          <div class="space-y-1">
            <h3 class="font-medium wrap-anywhere">{{ trip.title }}</h3>
            <p class="text-sm text-muted-foreground wrap-anywhere">
              <template v-if="trip.destination">{{ trip.destination }} · </template
              >{{ periodText(trip) }} · {{ whenText(trip, today) }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <template v-if="view !== 'deleted'">
              <Button
                variant="outline"
                size="sm"
                :aria-expanded="openId === trip.id"
                :aria-label="`Roteiro de ${trip.title}`"
                @click="openId = openId === trip.id ? null : trip.id"
              >
                {{ openId === trip.id ? 'Fechar roteiro' : 'Roteiro' }}
              </Button>
              <template v-if="canWrite">
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`Editar viagem ${trip.title}`"
                  :disabled="store.isBusy"
                  @click="edit(trip)"
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`Mover viagem para a lixeira: ${trip.title}`"
                  :disabled="store.isBusy"
                  @click="setState(trip, 'deleted')"
                >
                  Lixeira
                </Button>
              </template>
            </template>
            <Button
              v-else-if="canWrite"
              variant="outline"
              size="sm"
              :aria-label="`Restaurar viagem ${trip.title}`"
              :disabled="store.isBusy"
              @click="setState(trip, 'active')"
            >
              Restaurar
            </Button>
          </div>
          <TripPlan
            v-if="openId === trip.id && view !== 'deleted'"
            :trip="trip"
            :can-write="canWrite"
          />
        </li>
      </ul>
    </section>

    <section
      v-if="canWrite"
      aria-labelledby="viagens-editor"
      :class="sectionClass"
      class="space-y-4"
    >
      <h2 id="viagens-editor" :class="sectionTitleClass">
        {{ editing ? 'Editar viagem' : 'Nova viagem' }}
      </h2>
      <form novalidate @submit.prevent="whileLocked(save)">
        <fieldset :disabled="locked" class="grid min-w-0 gap-3 sm:grid-cols-2">
          <div class="space-y-1">
            <label for="viagens-nome" class="text-sm font-medium">Nome da viagem</label>
            <input
              id="viagens-nome"
              ref="titleInput"
              v-model="title"
              type="text"
              :maxlength="TRIP_TITLE_MAX"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="viagens-destino" class="text-sm font-medium">Destino (opcional)</label>
            <input
              id="viagens-destino"
              v-model="destination"
              type="text"
              :maxlength="TRIP_PLACE_MAX"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="viagens-ida" class="text-sm font-medium">Ida</label>
            <input id="viagens-ida" v-model="startDate" type="date" :class="fieldClass" />
          </div>
          <div class="space-y-1">
            <label for="viagens-volta" class="text-sm font-medium"
              >Volta (vazio: no mesmo dia)</label
            >
            <input
              id="viagens-volta"
              v-model="endDate"
              type="date"
              :min="startDate"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="viagens-moeda" class="text-sm font-medium">Moeda dos custos</label>
            <select
              id="viagens-moeda"
              v-model="currency"
              :disabled="editing !== null"
              :aria-describedby="editing ? 'viagens-moeda-ajuda' : undefined"
              :class="fieldClass"
            >
              <option v-for="option in CURRENCIES" :key="option.code" :value="option.code">
                {{ option.name }} ({{ option.code }})
              </option>
            </select>
            <p v-if="editing" id="viagens-moeda-ajuda" class="text-xs text-muted-foreground">
              A moeda não muda depois de criada: os custos do roteiro estão nela.
            </p>
          </div>
          <div class="space-y-1">
            <label for="viagens-orcamento" class="text-sm font-medium"
              >Orçamento em {{ currency }} (opcional)</label
            >
            <input
              id="viagens-orcamento"
              v-model="budget"
              type="text"
              inputmode="decimal"
              placeholder="0,00"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1 sm:col-span-2">
            <label for="viagens-notas" class="text-sm font-medium">Notas (opcional)</label>
            <textarea
              id="viagens-notas"
              v-model="notes"
              :maxlength="TRIP_NOTES_MAX"
              :class="areaClass"
            />
          </div>
          <div class="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit">{{ editing ? 'Salvar viagem' : 'Criar viagem' }}</Button>
            <Button v-if="editing" variant="ghost" @click="reset">Desistir</Button>
          </div>
        </fieldset>
      </form>
      <p
        v-if="notice?.place === 'form'"
        :role="notice.failed ? 'alert' : 'status'"
        class="text-sm"
        :class="notice.failed ? 'text-destructive' : 'text-muted-foreground'"
      >
        {{ notice.text }}
      </p>
    </section>
  </div>
</template>
