<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  APPLICATION_STAGES,
  WORK_MODELS,
  type Application,
  type ApplicationStage,
  type Resume,
  type WorkModel,
} from '@lifeos/contracts'
import { useApplicationsStore } from '@/core/career/applications.store'
import { useApplicationsData } from '@/core/career/useApplicationsData'
import {
  FOLLOW_UP_DAYS,
  RATE_DAYS,
  STAGE_LABEL,
  daysWithoutContact,
  followUpsDue,
  funnel,
  isClosedStage,
  isSentStage,
  openApplications,
  resumeLabel,
  responseRate,
  sortedResumes,
} from '@/core/career/applications.logic'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import { useToastStore } from '@/core/ui/toast.store'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { compactFieldClass, areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import InterviewsPanel from './InterviewsPanel.vue'
import ResumesPanel from './ResumesPanel.vue'

/**
 * Candidaturas (ADR-048). O app registra o que aconteceu; não envia nada para empresas e não
 * estima salário. Follow-up aparece depois de FOLLOW_UP_DAYS sem resposta nem contato.
 */
useApplicationsData()
const store = useApplicationsStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const today = computed(() => todayIn(timeZone.value))

const WORK_MODEL_LABEL: Record<WorkModel, string> = {
  remoto: 'Remoto',
  hibrido: 'Híbrido',
  presencial: 'Presencial',
  indefinido: 'Não informado',
}

const VIEW_LABEL = {
  open: 'Em aberto',
  closed: 'Encerradas',
  archived: 'Arquivadas',
  deleted: 'Lixeira',
} as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('open')

const selectedId = ref<string | null>(null)
const feedback = ref<string | null>(null)

const company = ref('')
const role = ref('')
const url = ref('')
const location = ref('')
const workModel = ref<WorkModel>('indefinido')
const salaryText = ref('')
const contact = ref('')
const stage = ref<ApplicationStage>('salva')
const appliedAt = ref('')
const lastContactAt = ref('')
const resumeId = ref('')
const notes = ref('')

const selected = computed(
  () => store.applications.find((application) => application.id === selectedId.value) ?? null,
)

const openCount = computed(() => openApplications(store.applications).length)
const due = computed(() => followUpsDue(store.applications, today.value))
const rate = computed(() => responseRate(store.applications, today.value, RATE_DAYS))
const funnelRows = computed(() => funnel(store.applications).filter((row) => row.count > 0))

const visible = computed(() =>
  byUpdatedDesc(
    store.applications.filter((application) => {
      if (view.value === 'open')
        return application.state === 'active' && !isClosedStage(application.stage)
      if (view.value === 'closed')
        return application.state === 'active' && isClosedStage(application.stage)
      return application.state === view.value
    }),
  ),
)

function rateText(): string {
  if (rate.value.rate === null) return `sem envios nos últimos ${RATE_DAYS} dias`
  return `${rate.value.rate}% (${rate.value.responded} de ${rate.value.sent} envios)`
}

function daysText(application: Application): string {
  const days = daysWithoutContact(application, today.value) ?? 0
  return `${days} ${days === 1 ? 'dia' : 'dias'}`
}

/** Data civil AAAA-MM-DD exibida como DD/MM/AAAA. */
function dateText(date: string): string {
  return `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
}

/** Só mostra link http(s): o campo é texto livre e não vira href se vier outro esquema. */
function safeUrl(application: Application): string | null {
  return /^https?:\/\//i.test(application.url) ? application.url : null
}

/** Versões que dá para escolher: as ativas e a que a candidatura já usa, mesmo arquivada. */
const resumeOptions = computed(() =>
  sortedResumes(store.resumes).filter(
    (resume) => resume.state === 'active' || resume.id === resumeId.value,
  ),
)

function resumeOf(application: Application): Resume | undefined {
  return store.resumes.find((resume) => resume.id === application.resumeId)
}

function canTrack(application: Application): boolean {
  return application.state === 'active' && isSentStage(application.stage)
}

async function registerContact(application: Application): Promise<void> {
  feedback.value = null
  const ok = await store.markContact(application, today.value)
  if (ok) feedback.value = `Contato com ${application.company} registrado hoje.`
}

async function onStageChange(application: Application, event: Event): Promise<void> {
  feedback.value = null
  const next = (event.target as HTMLSelectElement).value as ApplicationStage
  const ok = await store.changeStage(application, next, today.value)
  if (ok) feedback.value = `${application.company}: etapa atualizada para ${STAGE_LABEL[next]}.`
}

// Ao escolher uma etapa de envio sem data, a data de hoje vira o envio, para o follow-up contar.
watch(stage, (next) => {
  if (isSentStage(next) && !appliedAt.value) appliedAt.value = today.value
})

function open(application: Application): void {
  selectedId.value = application.id
  company.value = application.company
  role.value = application.role
  url.value = application.url
  location.value = application.location
  workModel.value = application.workModel
  salaryText.value = application.salaryText
  contact.value = application.contact
  stage.value = application.stage
  appliedAt.value = application.appliedAt ?? ''
  lastContactAt.value = application.lastContactAt ?? ''
  resumeId.value = application.resumeId ?? ''
  notes.value = application.notes
  feedback.value = null
  store.clearActionError()
}

function reset(): void {
  selectedId.value = null
  company.value = ''
  role.value = ''
  url.value = ''
  location.value = ''
  workModel.value = 'indefinido'
  salaryText.value = ''
  contact.value = ''
  stage.value = 'salva'
  appliedAt.value = ''
  lastContactAt.value = ''
  resumeId.value = ''
  notes.value = ''
  store.clearActionError()
}

function draft() {
  return {
    company: company.value,
    role: role.value,
    url: url.value,
    location: location.value,
    workModel: workModel.value,
    salaryText: salaryText.value,
    contact: contact.value,
    stage: stage.value,
    appliedAt: appliedAt.value || null,
    lastContactAt: lastContactAt.value || null,
    resumeId: resumeId.value || null,
    notes: notes.value,
  }
}

async function save(): Promise<void> {
  feedback.value = null
  store.clearActionError()
  const current = selected.value
  const input = draft()
  const ok = current
    ? await store.updateApplication(current, input)
    : await store.createApplication(input)
  if (ok) {
    feedback.value = current ? 'Candidatura salva.' : 'Candidatura criada.'
    if (!current) reset()
  }
}

async function changeState(
  application: Application,
  state: 'active' | 'archived' | 'deleted',
): Promise<void> {
  feedback.value = null
  const ok =
    state === 'deleted'
      ? await toast.removeWithUndo(application, {
          store,
          list: () => store.applications,
          remove: () => store.setApplicationState(application, 'deleted'),
          restore: (latest) => store.setApplicationState(latest, application.state),
          removed: `${application.company} foi para a lixeira.`,
          restored: `${application.company} voltou da lixeira.`,
        })
      : await store.setApplicationState(application, state)
  if (ok) {
    if (state !== 'deleted')
      feedback.value =
        state === 'archived'
          ? `${application.company} foi arquivada.`
          : `${application.company} voltou para as em aberto.`
    if (selectedId.value === application.id) reset()
  }
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Carreira"
      description="Candidaturas, follow-ups e taxa de retorno. Você registra o que aconteceu: nada é enviado para empresas."
    />

    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>
    <p v-if="store.actionError" role="alert" class="text-sm text-destructive">
      {{ store.actionError }}
    </p>
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>

    <section aria-labelledby="carreira-resumo" :class="sectionClass" class="space-y-3">
      <h2 id="carreira-resumo" :class="sectionTitleClass">Resumo</h2>
      <ul class="grid gap-x-8 gap-y-4 sm:grid-cols-3">
        <li>
          <p class="text-xs text-muted-foreground">Em aberto</p>
          <p
            class="text-3xl font-bold tracking-tight"
            :class="openCount === 0 ? 'text-muted-foreground' : ''"
          >
            {{ openCount }}
          </p>
        </li>
        <li>
          <p class="text-xs text-muted-foreground">Follow-ups devidos</p>
          <p
            class="text-3xl font-bold tracking-tight"
            :class="due.length === 0 ? 'text-muted-foreground' : ''"
          >
            {{ due.length }}
          </p>
        </li>
        <li>
          <p class="text-xs text-muted-foreground">Taxa de retorno ({{ RATE_DAYS }} dias)</p>
          <p class="text-lg font-semibold">{{ rateText() }}</p>
        </li>
      </ul>
    </section>

    <section aria-labelledby="carreira-followup" :class="sectionClass" class="space-y-3">
      <h2 id="carreira-followup" :class="sectionTitleClass">Follow-up devido ({{ due.length }})</h2>
      <p v-if="due.length === 0" :class="emptyClass">
        Nenhum follow-up devido. Candidaturas enviadas há {{ FOLLOW_UP_DAYS }} dias ou mais sem
        retorno aparecem aqui.
      </p>
      <ul v-else :class="ruledListClass">
        <li
          v-for="application in due"
          :key="application.id"
          class="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
        >
          <div class="min-w-0">
            <p class="truncate font-medium">{{ application.company }}: {{ application.role }}</p>
            <p class="text-sm text-muted-foreground">
              {{ STAGE_LABEL[application.stage] }} · sem retorno há {{ daysText(application) }}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            :aria-label="`Marcar contato hoje com ${application.company}`"
            :disabled="store.isBusy || !store.ready"
            @click="registerContact(application)"
          >
            Marcar contato hoje
          </Button>
        </li>
      </ul>
    </section>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="carreira-funil" :class="sectionClass" class="space-y-3">
        <h2 id="carreira-funil" :class="sectionTitleClass">Funil em aberto</h2>
        <p v-if="funnelRows.length === 0" :class="emptyClass">Nenhuma candidatura em aberto.</p>
        <ul v-else :class="ruledListClass" class="text-sm">
          <li v-for="row in funnelRows" :key="row.stage" class="flex justify-between gap-3 py-2">
            <span>{{ STAGE_LABEL[row.stage] }}</span>
            <span class="font-medium">{{ row.count }}</span>
          </li>
        </ul>
      </section>

      <section aria-labelledby="carreira-editor" :class="sectionClass" class="space-y-4">
        <h2 id="carreira-editor" :class="sectionTitleClass">
          {{ selected ? 'Editar candidatura' : 'Nova candidatura' }}
        </h2>
        <form class="grid gap-3" novalidate @submit.prevent="save">
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="carreira-empresa" class="text-sm font-medium">Empresa</label>
              <input
                id="carreira-empresa"
                v-model="company"
                type="text"
                maxlength="120"
                :class="fieldClass"
              />
            </div>
            <div class="space-y-1">
              <label for="carreira-vaga" class="text-sm font-medium">Vaga</label>
              <input
                id="carreira-vaga"
                v-model="role"
                type="text"
                maxlength="120"
                :class="fieldClass"
              />
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="carreira-etapa" class="text-sm font-medium">Etapa</label>
              <select id="carreira-etapa" v-model="stage" :class="fieldClass">
                <option v-for="option in APPLICATION_STAGES" :key="option" :value="option">
                  {{ STAGE_LABEL[option] }}
                </option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="carreira-modelo" class="text-sm font-medium">Modelo de trabalho</label>
              <select id="carreira-modelo" v-model="workModel" :class="fieldClass">
                <option v-for="option in WORK_MODELS" :key="option" :value="option">
                  {{ WORK_MODEL_LABEL[option] }}
                </option>
              </select>
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="carreira-envio" class="text-sm font-medium">Data do envio</label>
              <input id="carreira-envio" v-model="appliedAt" type="date" :class="fieldClass" />
            </div>
            <div class="space-y-1">
              <label for="carreira-ultimo-contato" class="text-sm font-medium"
                >Último contato</label
              >
              <input
                id="carreira-ultimo-contato"
                v-model="lastContactAt"
                type="date"
                :class="fieldClass"
              />
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="carreira-local" class="text-sm font-medium">Local</label>
              <input
                id="carreira-local"
                v-model="location"
                type="text"
                maxlength="120"
                :class="fieldClass"
                placeholder="Ex.: Lisboa, Porto"
              />
            </div>
            <div class="space-y-1">
              <label for="carreira-faixa" class="text-sm font-medium">Faixa salarial</label>
              <input
                id="carreira-faixa"
                v-model="salaryText"
                type="text"
                maxlength="120"
                :class="fieldClass"
                placeholder="Como está na vaga"
              />
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="carreira-link" class="text-sm font-medium">Link da vaga</label>
              <input
                id="carreira-link"
                v-model="url"
                type="url"
                maxlength="500"
                :class="fieldClass"
                placeholder="https://"
              />
            </div>
            <div class="space-y-1">
              <label for="carreira-contato" class="text-sm font-medium">Contato</label>
              <input
                id="carreira-contato"
                v-model="contact"
                type="text"
                maxlength="120"
                :class="fieldClass"
                placeholder="Recrutadora, e-mail ou canal"
              />
            </div>
          </div>

          <div class="space-y-1">
            <label for="carreira-curriculo" class="text-sm font-medium">Currículo usado</label>
            <select id="carreira-curriculo" v-model="resumeId" :class="fieldClass">
              <option value="">Não informado</option>
              <option v-for="resume in resumeOptions" :key="resume.id" :value="resume.id">
                {{ resumeLabel(resume) }}
              </option>
            </select>
            <p v-if="resumeOptions.length === 0" class="text-xs text-muted-foreground">
              Salve uma versão em “Currículos”, nesta página, para escolher aqui.
            </p>
          </div>

          <div class="space-y-1">
            <label for="carreira-notas" class="text-sm font-medium">Notas</label>
            <textarea id="carreira-notas" v-model="notes" maxlength="2000" :class="areaClass" />
          </div>

          <p class="text-xs text-muted-foreground">
            Escolher uma etapa de envio sem data usa a data de hoje como envio.
          </p>

          <div class="flex flex-wrap gap-2">
            <Button type="submit" :busy="store.isBusy" :disabled="!store.ready">
              {{ selected ? 'Salvar candidatura' : 'Criar candidatura' }}
            </Button>
            <Button variant="ghost" type="button" @click="reset">Nova candidatura</Button>
          </div>
        </form>
      </section>
    </div>

    <ResumesPanel />

    <InterviewsPanel :applications="store.applications" />

    <section aria-labelledby="carreira-lista" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="carreira-lista" :class="sectionTitleClass">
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

      <p v-if="visible.length === 0" :class="emptyClass">
        {{
          view === 'open'
            ? 'Nenhuma candidatura em aberto. Cadastre a primeira no formulário.'
            : 'Nada por aqui.'
        }}
      </p>
      <ul v-else :class="ruledListClass">
        <li
          v-for="application in visible"
          :key="application.id"
          class="space-y-3 px-3 py-4"
          :class="selectedId === application.id ? 'bg-accent text-accent-foreground' : ''"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="min-w-0 truncate font-medium">
              {{ application.company }}: {{ application.role }}
            </p>
            <span class="text-xs text-muted-foreground">
              {{ WORK_MODEL_LABEL[application.workModel]
              }}<template v-if="application.location"> · {{ application.location }}</template>
            </span>
          </div>
          <p class="text-sm text-muted-foreground">
            <template v-if="application.appliedAt"
              >Enviada em {{ dateText(application.appliedAt) }}</template
            >
            <template v-else>Ainda não enviada</template>
            <template v-if="application.lastContactAt">
              · último contato {{ dateText(application.lastContactAt) }}</template
            >
            <template v-if="application.salaryText"> · {{ application.salaryText }}</template>
          </p>
          <p v-if="resumeOf(application)" class="break-words text-sm text-muted-foreground">
            Currículo: {{ resumeLabel(resumeOf(application)!) }}
          </p>

          <div class="flex flex-wrap items-center gap-2">
            <template v-if="view === 'open' || view === 'closed'">
              <label :for="`etapa-${application.id}`" class="sr-only"
                >Etapa de {{ application.company }}</label
              >
              <select
                :id="`etapa-${application.id}`"
                :value="application.stage"
                :class="compactFieldClass"
                :aria-label="`Etapa de ${application.company}`"
                :disabled="store.isBusy || !store.ready"
                @change="onStageChange(application, $event)"
              >
                <option v-for="option in APPLICATION_STAGES" :key="option" :value="option">
                  {{ STAGE_LABEL[option] }}
                </option>
              </select>
            </template>
            <span v-else class="text-sm">{{ STAGE_LABEL[application.stage] }}</span>

            <Button
              v-if="canTrack(application)"
              variant="outline"
              size="sm"
              :aria-label="`Registrar contato hoje com ${application.company}`"
              :disabled="store.isBusy || !store.ready"
              @click="registerContact(application)"
            >
              Contato hoje
            </Button>
            <Button
              variant="outline"
              size="sm"
              :aria-label="`Editar candidatura ${application.company}`"
              :disabled="store.isBusy || !store.ready"
              @click="open(application)"
            >
              Editar
            </Button>
            <a
              v-if="safeUrl(application)"
              :href="safeUrl(application) ?? undefined"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >Vaga</a
            >
          </div>

          <div class="flex flex-wrap gap-2">
            <Button
              v-if="view === 'open' || view === 'closed'"
              variant="ghost"
              size="sm"
              :aria-label="`Arquivar candidatura ${application.company}`"
              :disabled="store.isBusy || !store.ready"
              @click="changeState(application, 'archived')"
            >
              Arquivar
            </Button>
            <Button
              v-if="view === 'archived'"
              variant="outline"
              size="sm"
              :aria-label="`Reativar candidatura ${application.company}`"
              :disabled="store.isBusy || !store.ready"
              @click="changeState(application, 'active')"
            >
              Reativar
            </Button>
            <Button
              v-if="view !== 'deleted'"
              variant="ghost"
              size="sm"
              :aria-label="`Enviar candidatura para a lixeira: ${application.company}`"
              :disabled="store.isBusy || !store.ready"
              @click="changeState(application, 'deleted')"
            >
              Lixeira
            </Button>
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar candidatura ${application.company}`"
              :disabled="store.isBusy || !store.ready"
              @click="changeState(application, 'active')"
            >
              Restaurar
            </Button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
