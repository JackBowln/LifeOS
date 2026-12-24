<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import {
  SCHEDULE_KINDS,
  SCHEDULE_NAME_MAX,
  SCHEDULE_NOTE_MAX,
  type ScheduleEntry,
  type ScheduleKind,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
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
import ScheduleImport from './ScheduleImport.vue'

/** Folgas e dias de trabalho das pessoas do espaço ativo (ADR-122). */
useScheduleData()
const auth = useAuthStore()
const confirm = useConfirmStore()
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
const { locked, whileLocked } = useFormLock()
const editing = ref<ScheduleEntry | null>(null)
const kind = ref<ScheduleKind>('folga')
const startDate = ref('')
const endDate = ref('')
const note = ref('')
const startInput = useTemplateRef<HTMLInputElement>('startInput')

/** Nome já usado neste espaço; sem períodos, o da conta. O que for digitado vale até salvar. */
const typedName = ref<string | null>(null)
const personName = computed({
  get: () => {
    const mine = store.entries.filter((entry) => entry.createdBy === uid.value)
    const latest = mine.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
    return typedName.value ?? latest?.personName ?? auth.user?.displayName ?? ''
  },
  set: (value: string) => (typedName.value = value),
})

const notice = ref<{ place: 'form' | 'list'; text: string; failed: boolean } | null>(null)
function finish(place: 'form' | 'list', ok: boolean, done: string): void {
  notice.value = { place, text: ok ? done : (store.actionError ?? ''), failed: !ok }
}

function reset(): void {
  editing.value = null
  kind.value = 'folga'
  startDate.value = ''
  endDate.value = ''
  note.value = ''
  typedName.value = null
}

// O período em edição é do espaço anterior: trocar de espaço não pode gravá-lo no novo.
watch(
  () => spaces.activeSpace?.id,
  () => {
    reset()
    notice.value = null
  },
)

async function edit(entry: ScheduleEntry): Promise<void> {
  editing.value = entry
  kind.value = entry.kind
  startDate.value = entry.startDate
  endDate.value = entry.endDate
  note.value = entry.note
  typedName.value = null
  notice.value = null
  await nextTick()
  startInput.value?.focus()
}

async function save(): Promise<void> {
  if (!startDate.value) {
    notice.value = { place: 'form', text: 'Informe a data inicial.', failed: true }
    return
  }
  const wasEditing = editing.value !== null
  const ok = await store.save(editing.value, {
    kind: kind.value,
    startDate: startDate.value,
    endDate: endDate.value || startDate.value,
    personName: personName.value,
    note: note.value,
  })
  finish('form', ok, wasEditing ? 'Período salvo.' : 'Período registrado.')
  if (ok) reset()
}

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
  finish('list', ok, `${text}: apagado.`)
  if (ok && editing.value?.id === entry.id) reset()
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Folgas"
      description="Folgas e dias de trabalho das pessoas do espaço, para ver quem está livre em cada dia."
    />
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
          <h3 :class="day.date === today ? 'font-semibold' : 'font-medium'">
            {{ day.label }}<template v-if="day.date === today"> (hoje)</template>
          </h3>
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
      <p
        v-if="notice?.place === 'list'"
        :role="notice.failed ? 'alert' : 'status'"
        class="text-sm"
        :class="notice.failed ? 'text-destructive' : 'text-muted-foreground'"
      >
        {{ notice.text }}
      </p>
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
                  @click="edit(entry)"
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

    <section
      v-if="canWrite"
      aria-labelledby="folgas-editor"
      :class="sectionClass"
      class="space-y-4"
    >
      <h2 id="folgas-editor" :class="sectionTitleClass">
        {{ editing ? 'Editar período' : 'Registrar período' }}
      </h2>
      <p class="text-sm text-muted-foreground">
        Todas as pessoas do espaço “{{ spaces.activeSpace?.name }}” veem o que você registrar aqui.
        Só você pode editar ou apagar.
      </p>
      <form novalidate @submit.prevent="whileLocked(save)">
        <fieldset :disabled="locked || !store.loaded" class="grid min-w-0 gap-3 sm:grid-cols-2">
          <div class="space-y-1">
            <label for="folgas-tipo" class="text-sm font-medium">Tipo</label>
            <select id="folgas-tipo" v-model="kind" :class="fieldClass">
              <option v-for="option in SCHEDULE_KINDS" :key="option" :value="option">
                {{ KIND_LABEL[option] }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="folgas-nome" class="text-sm font-medium">Seu nome neste espaço</label>
            <input
              id="folgas-nome"
              v-model="personName"
              type="text"
              :maxlength="SCHEDULE_NAME_MAX"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="folgas-inicio" class="text-sm font-medium">Primeiro dia</label>
            <input
              id="folgas-inicio"
              ref="startInput"
              v-model="startDate"
              type="date"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="folgas-fim" class="text-sm font-medium">Último dia</label>
            <input
              id="folgas-fim"
              v-model="endDate"
              type="date"
              :min="startDate"
              aria-describedby="folgas-fim-ajuda"
              :class="fieldClass"
            />
            <p id="folgas-fim-ajuda" class="text-xs text-muted-foreground">
              Vazio: só o primeiro dia.
            </p>
          </div>
          <div class="space-y-1 sm:col-span-2">
            <label for="folgas-nota" class="text-sm font-medium">Nota (opcional)</label>
            <input
              id="folgas-nota"
              v-model="note"
              type="text"
              :maxlength="SCHEDULE_NOTE_MAX"
              placeholder="Ex.: férias, turno da noite"
              :class="fieldClass"
            />
          </div>
          <div class="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" :busy="locked">
              {{ editing ? 'Salvar período' : 'Registrar' }}
            </Button>
            <Button v-if="editing" type="button" variant="ghost" @click="reset">Cancelar</Button>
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
    <p v-else-if="spaces.activeSpace" class="text-sm text-muted-foreground">
      Seu papel neste espaço é de leitor: você vê as folgas, mas não registra.
    </p>

    <ScheduleImport
      v-if="canWrite && store.loaded"
      :key="spaces.activeSpace?.id"
      :mine="[...periods.upcoming, ...periods.past]"
      :person-name="personName"
      :today="today"
    />
  </div>
</template>
