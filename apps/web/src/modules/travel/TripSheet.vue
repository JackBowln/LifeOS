<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { TRIP_NOTES_MAX, TRIP_PLACE_MAX, TRIP_TITLE_MAX, type Trip } from '@lifeos/contracts'
import { centsToAmountText, parseAmountToCents } from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useTravelStore } from '@/core/travel/travel.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

/** Cria ou edita uma viagem (LIFE-103). O roteiro tem a própria folha, no detalhe. */
const spaces = useSpacesStore()
const store = useTravelStore()
const toast = useToastStore()
const preferences = usePreferencesStore()

const currencyNames = new Intl.DisplayNames('pt-BR', { type: 'currency' })
const CURRENCIES = Intl.supportedValuesOf('currency')
  .map((code) => ({ code, name: currencyNames.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

const editing = shallowRef<Trip | null>(null)
const title = ref('')
const destination = ref('')
const startDate = ref('')
const endDate = ref('')
const currency = ref<string>(preferences.prefs.currency)
const budget = ref('')
const notes = ref('')
const error = ref<string | null>(null)

const {
  open: isOpen,
  dirty,
  dismiss,
  show,
  offline,
} = useDraftSheet(() => [
  title.value,
  destination.value,
  startDate.value,
  endDate.value,
  currency.value,
  budget.value,
  notes.value,
])
// O rascunho é do espaço em que foi aberto: trocar de espaço não pode gravá-lo no novo.
watch(
  () => spaces.activeSpace?.id,
  () => (isOpen.value = false),
)

function open(trip: Trip | null = null): void {
  if (isOpen.value) return
  editing.value = trip
  title.value = trip?.title ?? ''
  destination.value = trip?.destination ?? ''
  startDate.value = trip?.startDate ?? ''
  endDate.value = trip?.endDate ?? ''
  currency.value = trip?.currency ?? preferences.prefs.currency
  budget.value = trip?.budgetCents == null ? '' : centsToAmountText(trip.budgetCents)
  notes.value = trip?.notes ?? ''
  error.value = null
  show()
}

async function submit(): Promise<void> {
  error.value = null
  if (!startDate.value) {
    error.value = 'Informe o dia da ida.'
    return
  }
  const budgetCents = budget.value.trim() ? parseAmountToCents(budget.value) : null
  if (budget.value.trim() && !budgetCents) {
    error.value = 'Informe o orçamento, como 800 ou 800,50, ou deixe vazio.'
    return
  }
  // O registro pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = store.trips.find(({ id }) => id === editing.value?.id) ?? editing.value
  const ok = await store.saveTrip(current, {
    title: title.value,
    destination: destination.value,
    startDate: startDate.value,
    endDate: endDate.value || startDate.value,
    currency: currency.value,
    budgetCents,
    notes: notes.value,
  })
  if (!ok) {
    error.value = store.actionError
    return
  }
  isOpen.value = false
  toast.show({ text: current ? 'Viagem salva.' : 'Viagem criada.' })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar viagem' : 'Nova viagem'"
    :submit-label="editing ? 'Salvar viagem' : 'Criar viagem'"
    :dirty="dirty"
    :busy="store.isBusy"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="viagens-nome" class="text-sm font-medium">Nome da viagem</label>
        <input
          id="viagens-nome"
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
        <label for="viagens-volta" class="text-sm font-medium">Volta (vazio: no mesmo dia)</label>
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
    </div>
  </FormSheet>
</template>
