<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import {
  PROJECT_STATUSES,
  type Project,
  type ProjectStatus,
  type ProjectVersion,
} from '@lifeos/contracts'
import RecordLinks from '@/core/links/RecordLinks.vue'
import { useRecordLink } from '@/core/ui/useRecordLink'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { dateText, formatDateTime } from '@/shared/lib/format'
import HistoryPanel from '@/shared/ui/HistoryPanel.vue'
import {
  PRIORITY_LABEL,
  PROJECT_STATUS_LABEL,
  projectProgress,
  timelineBarOf,
  timelinePositionOf,
  timelineRangeOf,
  todayIn,
} from '@/core/work/work.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import TrashList from '@/core/ui/TrashList.vue'
import { useToastStore } from '@/core/ui/toast.store'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { compactFieldClass } from '@/shared/ui/field.variants'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { emptyClass, sectionClass, tabListClass } from '@/shared/ui/section.variants'
import ProjectSheet from './ProjectSheet.vue'
import ProjectTemplatesSheet from './ProjectTemplatesSheet.vue'

useWorkspaceData()
const work = useWorkStore()
const spaces = useSpacesStore()
const toast = useToastStore()
const preferences = usePreferencesStore()

function describeVersion(entry: ProjectVersion): string {
  const when = formatDateTime(entry.updatedAt, preferences.prefs.timeZone || env.defaultTimeZone)
  return `Versão ${entry.version} · ${entry.title} · ${PROJECT_STATUS_LABEL[entry.status]} · ${when}`
}

const listError = ref<string | null>(null)
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')
const projectSheet = useTemplateRef('projectSheet')
const templatesSheet = useTemplateRef('templatesSheet')

const active = computed(() => work.projects.filter((project) => project.state === 'active'))
const trashed = computed(() => work.projects.filter((project) => project.state === 'deleted'))
/** Aqui, e não na folha Meus modelos, que só abre para quem edita. */
const trashedTemplates = computed(() =>
  work.templates.filter((template) => template.state === 'deleted'),
)

async function run(action: () => Promise<boolean>, success: string): Promise<void> {
  listError.value = null
  if (await action()) toast.show({ text: success })
  else listError.value = work.actionError
}

function changeStatus(project: Project, value: ProjectStatus): Promise<void> {
  return run(() => work.updateProject(project, { status: value }), 'Status do projeto atualizado.')
}

async function trash(project: Project): Promise<void> {
  listError.value = null
  await toast.removeWithUndo(project, {
    store: work,
    list: () => work.projects,
    remove: () => work.setProjectState(project, 'deleted'),
    restore: (latest) => work.setProjectState(latest, 'active'),
    removed: `Projeto ${project.title} enviado para a lixeira.`,
    restored: `Projeto ${project.title} restaurado.`,
  })
}

const menuOf = (project: Project) => [
  { label: 'Editar projeto', icon: Pencil, run: () => projectSheet.value?.open(project) },
  { label: 'Enviar para a lixeira', icon: Trash2, run: () => trash(project) },
]

function progressOf(project: Project) {
  return projectProgress(project.id, work.tasks)
}

function progressText(project: Project): string {
  const progress = progressOf(project)
  if (progress.total === 0) return 'Sem tarefas vinculadas'
  return `${progress.done} de ${progress.total} tarefas concluídas`
}

// ---------- Visões: cards (padrão), lista e Kanban por status ----------

const PROJECT_VIEWS = [
  { id: 'cards', label: 'Cards' },
  { id: 'list', label: 'Lista' },
  { id: 'kanban', label: 'Kanban' },
  { id: 'timeline', label: 'Linha do tempo' },
] as const
type ProjectView = (typeof PROJECT_VIEWS)[number]['id']
const projectView = ref<ProjectView>('cards')

/** Vindo de um vínculo (ADR-141): mostra o cartão do projeto. */
useRecordLink(
  'projeto',
  () => work.ready,
  async (id) => {
    listError.value = null
    if (!active.value.some((project) => project.id === id)) {
      listError.value = 'Esse projeto não está mais neste espaço.'
      return
    }
    projectView.value = 'cards'
    // Um quadro depois: ao trocar de tela, o roteador ainda vai rolar para o topo.
    await nextTick()
    await new Promise(requestAnimationFrame)
    const title = document.getElementById(`projeto-${id}`)
    title?.scrollIntoView({ block: 'center' })
    title?.focus({ preventScroll: true })
  },
)

const today = computed(() => todayIn(preferences.prefs.timeZone || env.defaultTimeZone))
const timelineProjects = computed(() =>
  active.value.filter((project) => project.startDate || project.dueDate),
)
const undatedProjects = computed(() =>
  active.value.filter((project) => !project.startDate && !project.dueDate),
)
const timelineRange = computed(() => timelineRangeOf(timelineProjects.value, today.value))
const timelineRows = computed(() =>
  timelineProjects.value.map((project) => ({
    project,
    bar: timelineBarOf(project, timelineRange.value),
  })),
)
const todayMarker = computed(() => timelinePositionOf(today.value, timelineRange.value))

function datesLabel(project: Project): string {
  const parts: string[] = []
  if (project.startDate) parts.push(`Início ${dateText(project.startDate)}`)
  if (project.dueDate) parts.push(`Prazo ${dateText(project.dueDate)}`)
  return parts.join(' · ')
}

const projectsByStatus = computed(
  () =>
    Object.fromEntries(
      PROJECT_STATUSES.map((option) => [
        option,
        active.value.filter((project) => project.status === option),
      ]),
    ) as Record<ProjectStatus, Project[]>,
)
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Projetos"
      description="Objetivos com prazo. O progresso é o de tarefas concluídas do projeto."
    >
      <template v-if="canEdit" #actions>
        <Button size="sm" :disabled="!work.ready" @click="projectSheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Novo projeto
        </Button>
        <ActionMenu
          label="Mais ações de Projetos"
          :disabled="!work.ready"
          :items="[
            { label: 'Meus modelos', icon: LayoutTemplate, run: () => templatesSheet?.open() },
          ]"
        />
      </template>
    </PageHeader>

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>
    <p v-if="!canEdit" role="status" class="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
      Você lê este espaço: pode ver os projetos. Criar, editar e enviar à lixeira fica com quem
      edita.
    </p>

    <div :class="tabListClass" role="tablist" aria-label="Visões de projetos">
      <Button
        v-for="option in PROJECT_VIEWS"
        :key="option.id"
        role="tab"
        :aria-selected="projectView === option.id"
        variant="tab"
        size="sm"
        @click="projectView = option.id"
      >
        {{ option.label }}
      </Button>
    </div>

    <Skeleton v-if="!work.ready && !work.error" label="Carregando projetos…" block-class="h-32" />
    <p v-else-if="active.length === 0" :class="[sectionClass, emptyClass]">
      Nenhum projeto ainda.{{ canEdit ? ' Toque em Novo projeto e vincule tarefas a ele.' : '' }}
    </p>

    <ul v-else-if="projectView === 'cards'" class="grid gap-4 md:grid-cols-2">
      <li v-for="project in active" :key="project.id" :class="sectionClass" class="space-y-3">
        <div class="flex items-start justify-between gap-3">
          <h2
            :id="`projeto-${project.id}`"
            tabindex="-1"
            class="min-w-0 text-lg font-semibold tracking-tight break-words"
          >
            {{ project.title }}
          </h2>
          <span class="shrink-0 text-xs text-muted-foreground">{{
            PRIORITY_LABEL[project.priority]
          }}</span>
        </div>
        <p
          v-if="project.description"
          class="whitespace-pre-line break-words text-sm text-muted-foreground"
        >
          {{ project.description }}
        </p>

        <div class="space-y-1">
          <div class="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {{
                progressOf(project).total === 0
                  ? 'Sem tarefas vinculadas'
                  : `${progressOf(project).done} de ${progressOf(project).total} tarefas concluídas`
              }}
            </span>
            <span v-if="progressOf(project).percent !== null"
              >{{ progressOf(project).percent }}%</span
            >
          </div>
          <div
            v-if="progressOf(project).percent !== null"
            role="progressbar"
            :aria-label="`Progresso de ${project.title}`"
            :aria-valuenow="progressOf(project).percent ?? 0"
            aria-valuemin="0"
            aria-valuemax="100"
            class="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div class="h-full bg-primary" :style="{ width: `${progressOf(project).percent}%` }" />
          </div>
        </div>

        <p class="text-xs text-muted-foreground">
          <span v-if="project.startDate">Início {{ dateText(project.startDate) }} · </span>
          <span v-if="project.dueDate">Prazo {{ dateText(project.dueDate) }}</span>
          <span v-if="!project.startDate && !project.dueDate">Sem datas</span>
        </p>

        <div class="flex flex-wrap items-center gap-2">
          <label class="sr-only" :for="`status-${project.id}`">Status de {{ project.title }}</label>
          <select
            :id="`status-${project.id}`"
            :value="project.status"
            :class="compactFieldClass"
            :disabled="!canEdit || work.isBusy || !work.ready"
            @change="
              changeStatus(project, ($event.target as HTMLSelectElement).value as ProjectStatus)
            "
          >
            <option v-for="option in PROJECT_STATUSES" :key="option" :value="option">
              {{ PROJECT_STATUS_LABEL[option] }}
            </option>
          </select>
          <ActionMenu
            v-if="canEdit"
            :label="`Mais ações de ${project.title}`"
            :disabled="work.isBusy || !work.ready"
            :items="menuOf(project)"
          />
        </div>
        <RecordLinks
          :record="{ kind: 'projects', id: project.id }"
          :title="project.title"
          :can-edit="canEdit"
        />
        <HistoryPanel
          :title="project.title"
          :load="() => work.loadProjectHistory(project)"
          :describe="describeVersion"
          :restore="(entry) => work.restoreProjectVersion(project, entry)"
          :disabled="!canEdit || work.isBusy || !work.ready"
        />
      </li>
    </ul>

    <div
      v-else-if="projectView === 'kanban'"
      role="region"
      aria-label="Colunas de projetos"
      tabindex="0"
      class="relative grid gap-3 overflow-x-auto md:grid-cols-4"
    >
      <section
        v-for="option in PROJECT_STATUSES"
        :key="option"
        :aria-labelledby="`projeto-coluna-${option}`"
        class="flex min-w-56 flex-col gap-2"
      >
        <h2
          :id="`projeto-coluna-${option}`"
          class="flex items-center justify-between text-sm font-semibold"
        >
          {{ PROJECT_STATUS_LABEL[option] }}
          <span class="text-xs font-normal text-muted-foreground">{{
            projectsByStatus[option].length
          }}</span>
        </h2>
        <p
          v-if="projectsByStatus[option].length === 0"
          class="py-4 text-center text-xs text-muted-foreground"
        >
          Vazia
        </p>
        <article
          v-for="project in projectsByStatus[option]"
          :key="project.id"
          class="space-y-2 rounded-xl border border-transparent bg-card p-3 text-sm dark:border-border"
        >
          <div class="flex items-start justify-between gap-2">
            <h3 class="min-w-0 break-words font-medium">{{ project.title }}</h3>
            <ActionMenu
              v-if="canEdit"
              :label="`Mais ações de ${project.title}`"
              :disabled="work.isBusy || !work.ready"
              :items="menuOf(project)"
            />
          </div>
          <p class="text-xs text-muted-foreground">{{ progressText(project) }}</p>
          <p v-if="project.dueDate" class="text-xs text-muted-foreground">
            Prazo {{ dateText(project.dueDate) }}
          </p>
          <label class="sr-only" :for="`kanban-status-${project.id}`"
            >Status de {{ project.title }}</label
          >
          <select
            :id="`kanban-status-${project.id}`"
            :value="project.status"
            :class="compactFieldClass"
            :disabled="!canEdit || work.isBusy || !work.ready"
            @change="
              changeStatus(project, ($event.target as HTMLSelectElement).value as ProjectStatus)
            "
          >
            <option v-for="choice in PROJECT_STATUSES" :key="choice" :value="choice">
              {{ PROJECT_STATUS_LABEL[choice] }}
            </option>
          </select>
        </article>
      </section>
    </div>

    <div v-else-if="projectView === 'timeline'" :class="sectionClass" class="space-y-4">
      <p class="text-xs text-muted-foreground">
        De {{ timelineRange.start }} até {{ timelineRange.end }}. A linha vermelha marca hoje.
      </p>
      <ol v-if="timelineRows.length > 0" aria-label="Linha do tempo dos projetos" class="space-y-4">
        <li v-for="row in timelineRows" :key="row.project.id" class="space-y-1">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span class="min-w-0 break-words font-medium">{{ row.project.title }}</span>
            <span class="shrink-0 text-xs text-muted-foreground">{{
              datesLabel(row.project)
            }}</span>
          </div>
          <div class="relative h-6 overflow-hidden rounded bg-muted">
            <div
              v-if="row.bar"
              class="absolute inset-y-1 rounded bg-primary"
              aria-hidden="true"
              :style="{ left: `${row.bar.left}%`, width: `${row.bar.width}%` }"
            />
            <div
              class="absolute inset-y-0 w-px bg-destructive"
              aria-hidden="true"
              :style="{ left: `${todayMarker}%` }"
            />
          </div>
        </li>
      </ol>
      <p v-else :class="emptyClass">
        Nenhum projeto com datas. Informe início ou prazo para ver a linha do tempo.
      </p>
      <p v-if="undatedProjects.length > 0" class="text-xs text-muted-foreground">
        Sem datas: {{ undatedProjects.map((project) => project.title).join(', ') }}
      </p>
    </div>

    <div v-else :class="sectionClass" class="relative overflow-x-auto">
      <table class="w-full text-left text-sm">
        <caption class="sr-only">
          Projetos ativos
        </caption>
        <thead class="border-b border-border text-xs text-muted-foreground">
          <tr>
            <th scope="col" class="p-3 font-medium">Projeto</th>
            <th scope="col" class="p-3 font-medium">Status</th>
            <th scope="col" class="p-3 font-medium">Prioridade</th>
            <th scope="col" class="p-3 font-medium">Prazo</th>
            <th scope="col" class="p-3 font-medium">Progresso</th>
            <th v-if="canEdit" scope="col" class="p-3"><span class="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="project in active"
            :key="project.id"
            class="border-b border-border last:border-0"
          >
            <th scope="row" class="break-words p-3 text-left font-medium">{{ project.title }}</th>
            <td class="p-3">
              <label class="sr-only" :for="`lista-status-${project.id}`"
                >Status de {{ project.title }}</label
              >
              <select
                :id="`lista-status-${project.id}`"
                :value="project.status"
                :class="compactFieldClass"
                :disabled="!canEdit || work.isBusy || !work.ready"
                @change="
                  changeStatus(project, ($event.target as HTMLSelectElement).value as ProjectStatus)
                "
              >
                <option v-for="option in PROJECT_STATUSES" :key="option" :value="option">
                  {{ PROJECT_STATUS_LABEL[option] }}
                </option>
              </select>
            </td>
            <td class="p-3 text-muted-foreground">{{ PRIORITY_LABEL[project.priority] }}</td>
            <td class="p-3 text-muted-foreground">
              {{ project.dueDate ? dateText(project.dueDate) : 'Sem prazo' }}
            </td>
            <td class="p-3 text-muted-foreground">{{ progressText(project) }}</td>
            <td v-if="canEdit" class="p-3">
              <ActionMenu
                :label="`Mais ações de ${project.title}`"
                :disabled="work.isBusy || !work.ready"
                :items="menuOf(project)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <TrashList
      title="Lixeira de projetos"
      :class="sectionClass"
      :items="trashed"
      :label="(project) => project.title"
      :store="work"
      :restore="(project) => work.setProjectState(project, 'active')"
      :can-restore="canEdit"
      :busy="work.isBusy"
    />
    <TrashList
      title="Lixeira de modelos"
      :class="sectionClass"
      :items="trashedTemplates"
      :label="(template) => template.name"
      :store="work"
      :restore="(template) => work.setTemplateState(template, 'active')"
      :can-restore="canEdit"
      :busy="work.isBusy"
    />

    <template v-if="canEdit">
      <ProjectSheet ref="projectSheet" />
      <ProjectTemplatesSheet ref="templatesSheet" />
    </template>
  </div>
</template>
