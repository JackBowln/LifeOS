<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { Plus, Upload } from 'lucide-vue-next'
import type { ScheduleEntry } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { holidaysOn, holidayText } from '@/core/calendar/holidays'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import {
  KIND_LABEL,
  peopleOn,
  periodText,
  periodsOf,
  type PersonDay,
} from '@/core/schedule/schedule.logic'
import { useScheduleStore } from '@/core/schedule/schedule.store'
import { useScheduleData } from '@/core/schedule/useScheduleData'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { addDaysTo, todayIn } from '@/core/work/work.logic'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useToastStore } from '@/core/ui/toast.store'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import PeriodSheet from './PeriodSheet.vue'
import ScheduleImport from './ScheduleImport.vue'

/** Folgas e dias de trabalho das pessoas do espaço ativo (ADR-122). */
useScheduleData()
const auth = useAuthStore()
const confirm = useConfirmStore()
const toast = useToastStore()
const spaces = useSpacesStore()
const store = useScheduleStore()
const preferences = usePreferencesStore()

const uid = computed(() => auth.user?.uid ?? null)
const canWrite = computed(() => ['owner', 'editor'].includes(spaces.activeSpace?.role ?? ''))
const today = computed(() => todayIn(preferences.prefs.timeZone || env.defaultTimeZone))

// ---------- Quem está de folga, por dia ----------

const DAYS_SHOWN = 7
/** Distância, em dias, entre hoje e o primeiro dia mostrado. */
const offset = ref(0)
const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
})
const asDate = (date: string) => new Date(`${date}T00:00:00Z`)

const days = computed(() =>
  Array.from({ length: DAYS_SHOWN }, (_, index) => {
    const date = addDaysTo(today.value, offset.value + index)
    const people = peopleOn(store.entries, date)
    return {
      date,
      label: dayFormat.format(asDate(date)),
      holidays: holidaysOn(date, preferences.prefs.holidays).map(holidayText),
      off: people.filter((person) => person.kind === 'folga'),
      working: people.filter((person) => person.kind === 'trabalho'),
    }
  }),
)

function personText(person: PersonDay): string {
  const name = person.uid === uid.value ? `${person.name} (você)` : person.name
  return person.note ? `${name}: ${person.note}` : name
}

// ---------- Meus períodos ----------

const periods = computed(() => periodsOf(store.entries, uid.value, today.value))
const sheet = useTemplateRef('sheet')
const importer = useTemplateRef('importer')
const problem = ref<string | null>(null)

/** Nome já usado neste espaço; sem períodos, o da conta. */
const personName = computed(() => {
  const mine = store.entries.filter((entry) => entry.createdBy === uid.value)
  const latest = mine.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  return latest?.personName ?? auth.user?.displayName ?? ''
})

watch(
  () => spaces.activeSpace?.id,
  () => (problem.value = null),
)

async function remove(entry: ScheduleEntry): Promise<void> {
  const text = `${KIND_LABEL[entry.kind]}, ${periodText(entry)}`
  const accepted = await confirm.ask({
    title: 'Apagar este período?',
    text: `${text} será apagado. Não dá para desfazer.`,
    action: 'Apagar período',
    destructive: true,
  })
  if (!accepted) return
  const ok = await store.remove(entry)
  problem.value = ok ? null : store.actionError
  if (ok) toast.show({ text: `${text}: apagado.` })
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Folgas"
      description="Folgas e dias de trabalho das pessoas do espaço, para ver quem está livre em cada dia."
    >
      <template v-if="canWrite" #actions>
        <Button size="sm" :disabled="!store.loaded" @click="sheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Registrar período
        </Button>
        <ActionMenu
          label="Mais ações de Folgas"
          :disabled="!store.loaded"
          :items="[
            { label: 'Importar de texto ou planilha', icon: Upload, run: () => importer?.open() },
          ]"
        />
      </template>
    </PageHeader>
    <p v-if="spaces.activeSpace?.type === 'personal'" :class="[sectionClass, emptyClass]">
      Você está no espaço pessoal, que só você vê. Para juntar as folgas de outras pessoas, escolha
      ou crie um espaço compartilhado em Espaços.
    </p>
    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="folgas-dias" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="folgas-dias" :class="sectionTitleClass">Quem está de folga</h2>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Dias mostrados">
          <Button variant="outline" size="sm" @click="offset -= DAYS_SHOWN">7 dias antes</Button>
          <Button variant="ghost" size="sm" :disabled="offset === 0" @click="offset = 0">
            Voltar para hoje
          </Button>
          <Button variant="outline" size="sm" @click="offset += DAYS_SHOWN">7 dias depois</Button>
        </div>
      </div>
      <Skeleton
        v-if="!store.loaded && !store.error"
        label="Carregando folgas…"
        :count="7"
        block-class="h-12"
      />
      <ul v-else-if="store.loaded" aria-label="Dias" :class="ruledListClass" class="text-sm">
        <li
          v-for="day in days"
          :key="day.date"
          class="grid gap-1 py-3 sm:grid-cols-[14rem_minmax(0,1fr)]"
        >
          <div class="min-w-0">
            <h3 :class="day.date === today ? 'font-semibold' : 'font-medium'">
              {{ day.label }}<template v-if="day.date === today"> (hoje)</template>
            </h3>
            <p v-for="text in day.holidays" :key="text" class="text-xs wrap-anywhere">{{ text }}</p>
          </div>
          <div class="min-w-0 space-y-1 break-words">
            <p v-if="day.off.length > 0">
              <span class="font-medium">De folga:</span>
              {{ day.off.map(personText).join('; ') }}
            </p>
            <p v-if="day.working.length > 0" class="text-muted-foreground">
              Trabalhando: {{ day.working.map(personText).join('; ') }}
            </p>
            <p
              v-if="day.off.length === 0 && day.working.length === 0"
              class="text-muted-foreground"
            >
              Nada registrado
            </p>
          </div>
        </li>
      </ul>
      <p class="text-xs text-muted-foreground">
        Só aparece quem registrou o dia. Se dois períodos da mesma pessoa caem no mesmo dia, vale o
        mais curto.
      </p>
    </section>

    <section
      v-if="store.loaded && (canWrite || periods.upcoming.length + periods.past.length > 0)"
      aria-labelledby="folgas-minhas"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="folgas-minhas" :class="sectionTitleClass">Meus períodos</h2>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <p v-if="periods.upcoming.length === 0" :class="emptyClass">
        Nenhum período seu de hoje em diante.
      </p>
      <template
        v-for="group in [
          { title: '', label: 'Meus períodos', items: periods.upcoming },
          { title: 'Passados', label: 'Períodos passados', items: periods.past },
        ]"
        :key="group.label"
      >
        <component :is="group.title ? 'details' : 'div'" v-if="group.items.length > 0">
          <summary v-if="group.title" class="cursor-pointer py-2 text-sm font-medium">
            {{ group.title }} ({{ group.items.length }})
          </summary>
          <ul :aria-label="group.label" :class="ruledListClass" class="text-sm">
            <li
              v-for="entry in group.items"
              :key="entry.id"
              class="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <div class="min-w-0 break-words">
                <span class="font-medium">{{ KIND_LABEL[entry.kind] }}</span>,
                {{ periodText(entry) }}
                <span v-if="entry.note" class="block text-xs text-muted-foreground">
                  {{ entry.note }}
                </span>
              </div>
              <div v-if="canWrite" class="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  :aria-label="`Editar ${KIND_LABEL[entry.kind]}, ${periodText(entry)}`"
                  :disabled="store.isBusy"
                  @click="sheet?.open(entry)"
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`Apagar ${KIND_LABEL[entry.kind]}, ${periodText(entry)}`"
                  :disabled="store.isBusy"
                  @click="remove(entry)"
                >
                  Apagar
                </Button>
              </div>
            </li>
          </ul>
        </component>
      </template>
    </section>

    <p v-if="spaces.activeSpace && !canWrite" class="text-sm text-muted-foreground">
      Seu papel neste espaço é de leitor: você vê as folgas, mas não registra.
    </p>

    <template v-if="canWrite">
      <PeriodSheet ref="sheet" :person-name="personName" />
      <ScheduleImport
        ref="importer"
        :mine="[...periods.upcoming, ...periods.past]"
        :person-name="personName"
        :today="today"
      />
    </template>
  </div>
</template>
