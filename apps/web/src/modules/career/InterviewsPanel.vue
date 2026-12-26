<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import {
  INTERVIEW_FORMATS,
  INTERVIEW_KINDS,
  type Application,
  type Interview,
  type InterviewFormat,
  type InterviewKind,
  type InterviewStatus,
} from '@lifeos/contracts'
import { useInterviewsData } from '@/core/career/useInterviewsData'
import { useInterviewsStore } from '@/core/career/interviews.store'
import {
  FORMAT_LABEL,
  KIND_LABEL,
  STATUS_LABEL,
  archivedInterviews,
  instantFromLocal,
  interviewsNeedingOutcome,
  localFromInstant,
  pastInterviews,
  upcomingInterviews,
} from '@/core/career/interviews.logic'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/** Entrevistas de candidaturas (ADR-053). Ligadas a uma candidatura ativa; desfecho é registrado depois. */
const props = defineProps<{ applications: Application[] }>()

useInterviewsData()
const store = useInterviewsStore()
const toast = useToastStore()

const LOCAL_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
/** Referência de "agora" para as listas; atualizada a cada ação. */
const nowIso = ref(new Date().toISOString())

const problem = ref<string | null>(null)
const formError = ref<string | null>(null)

const applicationId = ref('')
const when = ref('')
const kind = ref<InterviewKind>('rh')
const format = ref<InterviewFormat>('online')
const place = ref('')
const notes = ref('')

const activeApplications = computed(() =>
  props.applications.filter((application) => application.state === 'active'),
)
const byId = computed(() => new Map(props.applications.map((a) => [a.id, a])))
const upcoming = computed(() => upcomingInterviews(store.interviews, nowIso.value, 10))
const pending = computed(() => interviewsNeedingOutcome(store.interviews, nowIso.value))
const past = computed(() => pastInterviews(store.interviews))
const archived = computed(() => archivedInterviews(store.interviews))

function companyOf(interview: Interview): string {
  const application = byId.value.get(interview.applicationId)
  return application ? `${application.company} — ${application.role}` : 'Candidatura removida'
}

function whenText(iso: string): string {
  return LOCAL_TIME.format(new Date(iso))
}

function refreshNow(): void {
  nowIso.value = new Date().toISOString()
}

const rescheduling = shallowRef<Interview | null>(null)
const { open, dirty, dismiss, show, offline } = useDraftSheet(() => [
  applicationId.value,
  when.value,
  kind.value,
  format.value,
  place.value,
  notes.value,
])

function write(): void {
  rescheduling.value = null
  applicationId.value = ''
  when.value = ''
  kind.value = 'rh'
  format.value = 'online'
  place.value = ''
  notes.value = ''
  formError.value = null
  show()
}

async function schedule(): Promise<void> {
  formError.value = null
  if (applicationId.value === '') {
    formError.value = 'Escolha a candidatura.'
    return
  }
  const scheduledAt = instantFromLocal(when.value)
  if (!scheduledAt) {
    formError.value = 'Informe a data e a hora da entrevista.'
    return
  }
  const ok = await store.createInterview({
    applicationId: applicationId.value,
    scheduledAt,
    kind: kind.value,
    format: format.value,
    place: place.value,
    status: 'agendada',
    notes: notes.value,
  })
  refreshNow()
  if (!ok) {
    formError.value = store.actionError
    return
  }
  open.value = false
  toast.show({ text: 'Entrevista agendada.' })
}

function report(ok: boolean, done: string): void {
  refreshNow()
  problem.value = ok ? null : store.actionError
  if (ok) toast.show({ text: done })
}

async function setStatus(interview: Interview, status: InterviewStatus): Promise<void> {
  report(
    await store.setStatus(interview, status),
    `Entrevista de ${companyOf(interview)} marcada como ${status === 'realizada' ? 'realizada' : 'cancelada'}.`,
  )
}

/** Nome da entrevista nos botões: a mesma candidatura pode ter várias. */
function nameOf(interview: Interview): string {
  return `${companyOf(interview)}, ${whenText(interview.scheduledAt)}`
}

function startReschedule(interview: Interview): void {
  rescheduling.value = interview
  when.value = localFromInstant(interview.scheduledAt)
  formError.value = null
  show()
}

async function reschedule(interview: Interview): Promise<void> {
  formError.value = null
  const scheduledAt = instantFromLocal(when.value)
  if (!scheduledAt) {
    formError.value = 'Informe a nova data e hora.'
    return
  }
  const ok = await store.reschedule(interview, scheduledAt)
  refreshNow()
  if (!ok) {
    formError.value = store.actionError
    return
  }
  open.value = false
  toast.show({
    text: `Entrevista de ${companyOf(interview)} reagendada para ${whenText(scheduledAt)}.`,
  })
}

async function setArchived(interview: Interview, value: boolean): Promise<void> {
  report(
    await store.setArchived(interview, value),
    `Entrevista de ${companyOf(interview)} ${value ? 'arquivada' : 'reativada'}.`,
  )
}

const menuOf = (interview: Interview, list: string) => [
  ...(list === 'past' ? [] : [{ label: 'Reagendar', run: () => startReschedule(interview) }]),
  ...(list === 'pending'
    ? [{ label: 'Marcar como cancelada', run: () => setStatus(interview, 'cancelada') }]
    : []),
  { label: 'Arquivar', run: () => setArchived(interview, true) },
]

const lists = computed(() => [
  { key: 'pending', title: 'Aguardando o registro do desfecho', items: pending.value },
  { key: 'upcoming', title: 'Próximas', items: upcoming.value },
  { key: 'past', title: 'Anteriores', items: past.value },
  { key: 'archived', title: 'Arquivadas', items: archived.value },
])

const KIND_OPTIONS = INTERVIEW_KINDS
const FORMAT_OPTIONS = INTERVIEW_FORMATS
</script>

<template>
  <section aria-labelledby="entrevistas-titulo" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="entrevistas-titulo" :class="sectionTitleClass">Entrevistas</h2>
      <Button
        variant="outline"
        size="sm"
        :disabled="!store.ready || activeApplications.length === 0"
        @click="write"
      >
        Agendar entrevista
      </Button>
    </div>
    <p class="text-sm text-muted-foreground">
      {{
        activeApplications.length === 0
          ? 'Cadastre uma candidatura para agendar entrevistas.'
          : 'O horário fica no fuso do aparelho.'
      }}
    </p>
    <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>

    <template v-for="list in lists" :key="list.key">
      <div
        v-if="list.items.length || list.key === 'upcoming'"
        class="space-y-2 border-t border-border pt-4"
      >
        <h3 class="text-sm font-medium">{{ list.title }}</h3>
        <ul
          v-if="list.items.length"
          :aria-label="list.title"
          :class="ruledListClass"
          class="text-sm"
        >
          <li v-for="interview in list.items" :key="interview.id" class="space-y-2 py-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0 break-words">
                <span class="font-medium">{{ companyOf(interview) }}</span>
                <span class="block text-xs text-muted-foreground">
                  {{ whenText(interview.scheduledAt) }} · {{ KIND_LABEL[interview.kind] }} ·
                  {{ FORMAT_LABEL[interview.format]
                  }}<template v-if="interview.place"> · {{ interview.place }}</template
                  ><template v-if="list.key === 'past' || list.key === 'archived'">
                    · {{ STATUS_LABEL[interview.status] }}</template
                  >
                </span>
                <span
                  v-if="interview.previousDates?.length"
                  class="block text-xs text-muted-foreground"
                >
                  Horários anteriores: {{ interview.previousDates.map(whenText).join('; ') }}
                </span>
                <span
                  v-if="interview.notes && (list.key === 'past' || list.key === 'archived')"
                  class="block whitespace-pre-wrap text-xs"
                  >{{ interview.notes }}</span
                >
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <Button
                  v-if="list.key === 'pending'"
                  variant="outline"
                  size="sm"
                  :disabled="store.isBusy"
                  @click="setStatus(interview, 'realizada')"
                >
                  Marcar realizada
                </Button>
                <Button
                  v-if="list.key === 'archived'"
                  variant="outline"
                  size="sm"
                  :aria-label="`Reativar entrevista: ${nameOf(interview)}`"
                  :disabled="store.isBusy"
                  @click="setArchived(interview, false)"
                >
                  Reativar
                </Button>
                <ActionMenu
                  v-else
                  :label="`Mais ações da entrevista: ${nameOf(interview)}`"
                  :disabled="store.isBusy"
                  :items="menuOf(interview, list.key)"
                />
              </div>
            </div>
          </li>
        </ul>
        <p v-else :class="emptyClass">Nenhuma entrevista agendada.</p>
      </div>
    </template>

    <FormSheet
      :open="open"
      :title="rescheduling ? 'Reagendar entrevista' : 'Agendar entrevista'"
      :submit-label="rescheduling ? 'Salvar novo horário' : 'Agendar'"
      :dirty="dirty"
      :busy="store.isBusy"
      :disabled="!store.ready"
      :offline="offline"
      :error="formError"
      @dismiss="dismiss"
      @submit="rescheduling ? reschedule(rescheduling) : schedule()"
    >
      <template v-if="rescheduling">
        <p class="text-sm font-medium wrap-anywhere">{{ companyOf(rescheduling) }}</p>
        <div class="space-y-1">
          <label for="entrevista-novo-horario" class="text-sm font-medium">Nova data e hora</label>
          <input
            id="entrevista-novo-horario"
            v-model="when"
            type="datetime-local"
            :class="fieldClass"
          />
        </div>
      </template>
      <div v-else class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1 sm:col-span-2">
          <label for="entrevista-candidatura" class="text-sm font-medium">Candidatura</label>
          <select id="entrevista-candidatura" v-model="applicationId" :class="fieldClass">
            <option value="">Escolha uma candidatura</option>
            <option
              v-for="application in activeApplications"
              :key="application.id"
              :value="application.id"
            >
              {{ application.company }} — {{ application.role }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="entrevista-quando" class="text-sm font-medium">Data e hora</label>
          <input id="entrevista-quando" v-model="when" type="datetime-local" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label for="entrevista-tipo" class="text-sm font-medium">Tipo</label>
          <select id="entrevista-tipo" v-model="kind" :class="fieldClass">
            <option v-for="option in KIND_OPTIONS" :key="option" :value="option">
              {{ KIND_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="entrevista-formato" class="text-sm font-medium">Formato</label>
          <select id="entrevista-formato" v-model="format" :class="fieldClass">
            <option v-for="option in FORMAT_OPTIONS" :key="option" :value="option">
              {{ FORMAT_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="entrevista-local" class="text-sm font-medium">Local ou link</label>
          <input
            id="entrevista-local"
            v-model="place"
            type="text"
            maxlength="300"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1 sm:col-span-2">
          <label for="entrevista-notas" class="text-sm font-medium">Notas</label>
          <textarea
            id="entrevista-notas"
            v-model="notes"
            rows="2"
            maxlength="2000"
            :class="areaClass"
          />
        </div>
      </div>
    </FormSheet>
  </section>
</template>
