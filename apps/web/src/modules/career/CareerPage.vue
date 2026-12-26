<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Archive, Plus, Trash2 } from 'lucide-vue-next'
import {
  APPLICATION_STAGES,
  type Application,
  type ApplicationStage,
  type Resume,
} from '@lifeos/contracts'
import { useApplicationsStore } from '@/core/career/applications.store'
import { useApplicationsData } from '@/core/career/useApplicationsData'
import {
  FOLLOW_UP_DAYS,
  RATE_DAYS,
  STAGE_LABEL,
  WORK_MODEL_LABEL,
  daysWithoutContact,
  followUpsDue,
  funnel,
  isClosedStage,
  isSentStage,
  openApplications,
  resumeLabel,
  responseRate,
} from '@/core/career/applications.logic'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import { useToastStore } from '@/core/ui/toast.store'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { compactFieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  tabListClass,
} from '@/shared/ui/section.variants'
import ApplicationSheet from './ApplicationSheet.vue'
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

const TABS = [
  { id: 'candidaturas', label: 'Candidaturas' },
  { id: 'entrevistas', label: 'Entrevistas' },
  { id: 'curriculos', label: 'Currículos' },
] as const
/** A aba vive no endereço, como na Casa (ADR-138). */
const route = useRoute()
const router = useRouter()
const tab = computed(() => TABS.find(({ id }) => id === route.query.aba)?.id ?? TABS[0].id)

const VIEW_LABEL = {
  open: 'Em aberto',
  closed: 'Encerradas',
  archived: 'Arquivadas',
  deleted: 'Lixeira',
} as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('open')

const sheet = useTemplateRef('sheet')
const feedback = ref<string | null>(null)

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

const menuOf = (application: Application) => [
  ...(application.state === 'active'
    ? [{ label: 'Arquivar', icon: Archive, run: () => changeState(application, 'archived') }]
    : []),
  {
    label: 'Enviar para a lixeira',
    icon: Trash2,
    run: () => changeState(application, 'deleted'),
  },
]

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
  if (ok && state !== 'deleted')
    toast.show({
      text:
        state === 'archived'
          ? `${application.company} foi arquivada.`
          : `${application.company} voltou para as em aberto.`,
    })
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Carreira"
      description="Candidaturas, follow-ups e taxa de retorno. Você registra o que aconteceu: nada é enviado para empresas."
    >
      <template v-if="tab === 'candidaturas'" #actions>
        <Button size="sm" :disabled="!store.ready" @click="sheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Nova candidatura
        </Button>
      </template>
    </PageHeader>

    <div role="tablist" aria-label="Seções de Carreira" :class="tabListClass">
      <Button
        v-for="item in TABS"
        :key="item.id"
        role="tab"
        :aria-selected="tab === item.id"
        variant="tab"
        size="sm"
        class="max-sm:flex-1"
        @click="router.replace({ query: item.id === TABS[0].id ? {} : { aba: item.id } })"
      >
        {{ item.label }}
      </Button>
    </div>

    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>
    <p v-if="store.actionError" role="alert" class="text-sm text-destructive">
      {{ store.actionError }}
    </p>
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>

    <InterviewsPanel v-if="tab === 'entrevistas'" :applications="store.applications" />
    <ResumesPanel v-else-if="tab === 'curriculos'" />
    <Skeleton v-else-if="!store.loaded && !store.error" label="Carregando candidaturas…" />
    <template v-else-if="store.loaded">
      <section aria-labelledby="carreira-resumo" :class="sectionClass" class="space-y-3">
        <h2 id="carreira-resumo" :class="sectionTitleClass">Resumo</h2>
        <ul class="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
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
          <li class="max-sm:col-span-2">
            <p class="text-xs text-muted-foreground">Taxa de retorno ({{ RATE_DAYS }} dias)</p>
            <p class="text-lg font-semibold">{{ rateText() }}</p>
          </li>
        </ul>
      </section>

      <section aria-labelledby="carreira-followup" :class="sectionClass" class="space-y-3">
        <h2 id="carreira-followup" :class="sectionTitleClass">
          Follow-up devido ({{ due.length }})
        </h2>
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
              ? 'Nenhuma candidatura em aberto. Toque em Nova candidatura para criar a primeira.'
              : 'Nada por aqui.'
          }}
        </p>
        <ul v-else :class="ruledListClass">
          <li v-for="application in visible" :key="application.id" class="space-y-3 px-3 py-4">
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
                @click="sheet?.open(application)"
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
              <Button
                v-if="view === 'archived' || view === 'deleted'"
                variant="outline"
                size="sm"
                :aria-label="`${view === 'archived' ? 'Reativar' : 'Restaurar'} candidatura ${application.company}`"
                :disabled="store.isBusy || !store.ready"
                @click="changeState(application, 'active')"
              >
                {{ view === 'archived' ? 'Reativar' : 'Restaurar' }}
              </Button>
              <ActionMenu
                v-if="view !== 'deleted'"
                :label="`Mais ações de ${application.company}`"
                :disabled="store.isBusy || !store.ready"
                :items="menuOf(application)"
              />
            </div>
          </li>
        </ul>
      </section>
    </template>

    <ApplicationSheet ref="sheet" />
  </div>
</template>
