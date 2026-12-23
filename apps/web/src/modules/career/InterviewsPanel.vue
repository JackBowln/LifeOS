<script setup lang="ts">
import { computed, ref, useId } from 'vue'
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
import Button from '@/shared/ui/Button.vue'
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

const LOCAL_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
/** Referência de "agora" para as listas; atualizada a cada ação. */
const nowIso = ref(new Date().toISOString())

const feedback = ref<string | null>(null)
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

async function schedule(): Promise<void> {
  feedback.value = null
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
  feedback.value = 'Entrevista agendada.'
  when.value = ''
  place.value = ''
  notes.value = ''
}

async function setStatus(interview: Interview, status: InterviewStatus): Promise<void> {
  feedback.value = null
  const ok = await store.setStatus(interview, status)
  refreshNow()
  feedback.value = ok
    ? `Entrevista de ${companyOf(interview)} marcada como ${status === 'realizada' ? 'realizada' : 'cancelada'}.`
    : (store.actionError ?? null)
}

const newDateId = useId()
const rescheduling = ref<{ id: string; when: string } | null>(null)
const rescheduleError = ref<string | null>(null)

/** Nome da entrevista nos botões: a mesma candidatura pode ter várias. */
function nameOf(interview: Interview): string {
  return `${companyOf(interview)}, ${whenText(interview.scheduledAt)}`
}

function startReschedule(interview: Interview): void {
  rescheduleError.value = null
  rescheduling.value = { id: interview.id, when: localFromInstant(interview.scheduledAt) }
}

async function reschedule(interview: Interview): Promise<void> {
  feedback.value = null
  rescheduleError.value = null
  const scheduledAt = instantFromLocal(rescheduling.value?.when ?? '')
  if (!scheduledAt) {
    rescheduleError.value = 'Informe a nova data e hora.'
    return
  }
  const ok = await store.reschedule(interview, scheduledAt)
  refreshNow()
  if (!ok) {
    rescheduleError.value = store.actionError
    return
  }
  rescheduling.value = null
  feedback.value = `Entrevista de ${companyOf(interview)} reagendada para ${whenText(scheduledAt)}.`
}

async function setArchived(interview: Interview, value: boolean): Promise<void> {
  feedback.value = null
  const ok = await store.setArchived(interview, value)
  refreshNow()
  feedback.value = ok
    ? `Entrevista de ${companyOf(interview)} ${value ? 'arquivada' : 'reativada'}.`
    : (store.actionError ?? null)
}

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
    <h2 id="entrevistas-titulo" :class="sectionTitleClass">Entrevistas</h2>
    <p class="text-sm text-muted-foreground">
      Agende entrevistas de candidaturas ativas. O horário fica no fuso do aparelho.
    </p>

    <form class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="schedule">
      <div class="space-y-1 sm:col-span-2">
        <label for="entrevista-candidatura" class="text-sm font-medium">Candidatura</label>
        <select
          id="entrevista-candidatura"
          v-model="applicationId"
          :class="fieldClass"
          class="w-full"
        >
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
        <input
          id="entrevista-quando"
          v-model="when"
          type="datetime-local"
          :class="fieldClass"
          class="w-full"
        />
      </div>
      <div class="space-y-1">
        <label for="entrevista-tipo" class="text-sm font-medium">Tipo</label>
        <select id="entrevista-tipo" v-model="kind" :class="fieldClass" class="w-full">
          <option v-for="option in KIND_OPTIONS" :key="option" :value="option">
            {{ KIND_LABEL[option] }}
          </option>
        </select>
      </div>
      <div class="space-y-1">
        <label for="entrevista-formato" class="text-sm font-medium">Formato</label>
        <select id="entrevista-formato" v-model="format" :class="fieldClass" class="w-full">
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
          class="w-full"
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
          class="w-full"
        />
      </div>
      <div class="sm:col-span-2">
        <Button
          type="submit"
          size="sm"
          :busy="store.isBusy"
          :disabled="!store.ready || activeApplications.length === 0"
        >
          Agendar entrevista
        </Button>
        <p v-if="activeApplications.length === 0" class="mt-2 text-xs text-muted-foreground">
          Cadastre uma candidatura para agendar entrevistas.
        </p>
      </div>
    </form>
    <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>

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
              <div class="flex flex-wrap gap-2">
                <template v-if="list.key === 'pending'">
                  <Button
                    variant="outline"
                    size="sm"
                    :disabled="store.isBusy"
                    @click="setStatus(interview, 'realizada')"
                  >
                    Marcar realizada
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    :disabled="store.isBusy"
                    @click="setStatus(interview, 'cancelada')"
                  >
                    Cancelar
                  </Button>
                </template>
                <Button
                  v-if="list.key === 'pending' || list.key === 'upcoming'"
                  variant="ghost"
                  size="sm"
                  :aria-label="`Reagendar entrevista: ${nameOf(interview)}`"
                  :disabled="store.isBusy"
                  @click="startReschedule(interview)"
                >
                  Reagendar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`${list.key === 'archived' ? 'Reativar' : 'Arquivar'} entrevista: ${nameOf(interview)}`"
                  :disabled="store.isBusy"
                  @click="setArchived(interview, list.key !== 'archived')"
                >
                  {{ list.key === 'archived' ? 'Reativar' : 'Arquivar' }}
                </Button>
              </div>
            </div>
            <form
              v-if="rescheduling?.id === interview.id && list.key !== 'archived'"
              class="space-y-2"
              novalidate
              @submit.prevent="reschedule(interview)"
            >
              <label :for="newDateId" class="text-sm font-medium">Nova data e hora</label>
              <input
                :id="newDateId"
                v-model="rescheduling.when"
                type="datetime-local"
                :class="fieldClass"
                class="max-w-xs"
              />
              <p v-if="rescheduleError" role="alert" class="text-sm text-destructive">
                {{ rescheduleError }}
              </p>
              <div class="flex flex-wrap gap-2">
                <Button type="submit" size="sm" :busy="store.isBusy">Salvar novo horário</Button>
                <Button variant="ghost" size="sm" @click="rescheduling = null">Desistir</Button>
              </div>
            </form>
          </li>
        </ul>
        <p v-else :class="emptyClass">Nenhuma entrevista agendada.</p>
      </div>
    </template>
  </section>
</template>
