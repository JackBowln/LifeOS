<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  HOLIDAY_COUNTRIES,
  HOLIDAY_NAME_MAX,
  LOCAL_HOLIDAYS_MAX,
  LocalHolidaySchema,
  sameLocalHoliday,
  type HolidayCountry,
  type LocalHoliday,
} from '@lifeos/contracts'
import { COUNTRY_LABEL } from '@/core/calendar/holidays'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Países e feriados municipais mostrados no Calendário e em Folgas (ADR-140). */
const preferences = usePreferencesStore()
const chosen = computed(() => preferences.prefs.holidays)
const locals = computed(() => [...chosen.value.local].sort((a, b) => a.day.localeCompare(b.day)))
const isFull = computed(() => locals.value.length >= LOCAL_HOLIDAYS_MAX)

const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, '0'),
  name: monthFormat.format(new Date(Date.UTC(2024, index, 1))),
}))
const dayText = ({ day }: LocalHoliday) =>
  `${Number(day.slice(3))} de ${MONTHS[Number(day.slice(0, 2)) - 1]?.name}`

const day = ref<number | string>('')
const month = ref('')
const name = ref('')
const error = ref<string | null>(null)
const feedback = ref<string | null>(null)

function setCountry(country: HolidayCountry, enabled: boolean): void {
  preferences.update({
    holidays: {
      ...chosen.value,
      countries: HOLIDAY_COUNTRIES.filter((item) =>
        item === country ? enabled : chosen.value.countries.includes(item),
      ),
    },
  })
}

function add(): void {
  error.value = null
  feedback.value = null
  const parsed = LocalHolidaySchema.safeParse({
    day: `${month.value}-${String(day.value).padStart(2, '0')}`,
    name: name.value,
  })
  if (!parsed.success) {
    error.value = parsed.error.issues[0]?.message ?? 'Confira o feriado.'
    return
  }
  if (chosen.value.local.some((item) => sameLocalHoliday(item, parsed.data))) {
    error.value = 'Esse feriado já está na lista.'
    return
  }
  preferences.update({
    holidays: { ...chosen.value, local: [...chosen.value.local, parsed.data] },
  })
  feedback.value = `${parsed.data.name} foi adicionado.`
  day.value = ''
  month.value = ''
  name.value = ''
}

function remove(holiday: LocalHoliday): void {
  error.value = null
  preferences.update({
    holidays: {
      ...chosen.value,
      local: chosen.value.local.filter((item) => !sameLocalHoliday(item, holiday)),
    },
  })
  feedback.value = `${holiday.name} foi removido.`
}
</script>

<template>
  <section aria-labelledby="feriados" :class="sectionClass" class="space-y-6">
    <div class="space-y-1">
      <h2 id="feriados" :class="sectionTitleClass">Feriados</h2>
      <p class="text-sm text-muted-foreground">
        Aparecem no Calendário e em Folgas. Só você vê esta escolha.
      </p>
    </div>

    <fieldset class="space-y-2">
      <legend class="text-sm font-medium">Feriados nacionais</legend>
      <label
        v-for="country in HOLIDAY_COUNTRIES"
        :key="country"
        class="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
      >
        <input
          type="checkbox"
          class="size-5 accent-primary"
          :checked="chosen.countries.includes(country)"
          @change="setCountry(country, ($event.target as HTMLInputElement).checked)"
        />
        {{ COUNTRY_LABEL[country] }}
      </label>
    </fieldset>

    <div class="space-y-3">
      <h3 class="text-sm font-medium">Feriados municipais</h3>
      <ul v-if="locals.length" aria-label="Feriados municipais" :class="ruledListClass">
        <li
          v-for="holiday in locals"
          :key="`${holiday.day} ${holiday.name}`"
          class="flex items-center justify-between gap-3 py-2 text-sm"
        >
          <span class="min-w-0 wrap-anywhere">{{ dayText(holiday) }}: {{ holiday.name }}</span>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Remover ${holiday.name}, ${dayText(holiday)}`"
            @click="remove(holiday)"
          >
            Remover
          </Button>
        </li>
      </ul>

      <form class="grid gap-3 sm:grid-cols-[6rem_12rem_1fr]" novalidate @submit.prevent="add">
        <div class="space-y-1">
          <label for="feriado-dia" class="text-sm font-medium">Dia</label>
          <input
            id="feriado-dia"
            v-model="day"
            type="number"
            inputmode="numeric"
            min="1"
            max="31"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label for="feriado-mes" class="text-sm font-medium">Mês</label>
          <select id="feriado-mes" v-model="month" :class="fieldClass">
            <option value="" disabled>Escolha</option>
            <option v-for="item in MONTHS" :key="item.value" :value="item.value">
              {{ item.name }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="feriado-nome" class="text-sm font-medium">Nome do feriado</label>
          <input
            id="feriado-nome"
            v-model="name"
            type="text"
            autocomplete="off"
            :maxlength="HOLIDAY_NAME_MAX"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-2 sm:col-span-3">
          <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
          <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
          <Button type="submit" variant="outline" :disabled="isFull">Adicionar feriado</Button>
          <p class="text-xs text-muted-foreground">
            {{
              isFull
                ? `Você chegou ao limite de ${LOCAL_HOLIDAYS_MAX}. Remova um para adicionar outro.`
                : 'Repete todo ano no mesmo dia.'
            }}
          </p>
        </div>
      </form>
    </div>
  </section>
</template>
