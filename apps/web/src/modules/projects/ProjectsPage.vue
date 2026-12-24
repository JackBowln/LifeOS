<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  PROJECT_STATUSES,
  TITLE_MAX,
  type Priority,
  type Project,
  type ProjectStatus,
  type ProjectVersion,
  type SavedProjectTemplate,
} from '@lifeos/contracts'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { formatDateTime } from '@/shared/lib/format'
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
import { PROJECT_TEMPLATES, findProjectTemplate } from '@/core/work/project-templates'
import { useToastStore } from '@/core/ui/toast.store'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { areaClass, compactFieldClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  tabListClass,
} from '@/shared/ui/section.variants'

useWorkspaceData()
const work = useWorkStore()
const toast = useToastStore()
const preferences = usePreferencesStore()

function describeVersion(entry: ProjectVersion): string {
  const when = formatDateTime(entry.updatedAt, preferences.prefs.timeZone || env.defaultTimeZone)
  return `Versão ${entry.version} · ${entry.title} · ${PROJECT_STATUS_LABEL[entry.status]} · ${when}`
}

const title = ref('')
const description = ref('')
const status = ref<ProjectStatus>('planned')
const priority = ref<Priority>('none')
const startDate = ref('')
const dueDate = ref('')
const templateId = ref('')
const formError = ref<string | null>(null)
const feedback = ref<string | null>(null)
const listError = ref<string | null>(null)

const active = computed(() => work.projects.filter((project) => project.state === 'active'))
const PRIORITY_OPTIONS: Priority[] = ['none', 'low', 'medium', 'high']

const userTemplates = computed(() =>
  work.templates.filter((template) => template.state === 'active'),
)
const selectedTemplate = computed(
  () =>
    findProjectTemplate(templateId.value) ??
    userTemplates.value.find((template) => template.id === templateId.value) ??
    null,
)

// ---------- Meus modelos ----------

const editingTemplateId = ref<string | null>(null)
const templateName = ref('')
const templateDescription = ref('')
const templateTasks = ref('')
const templateError = ref<string | null>(null)

function resetTemplateForm(): void {
  editingTemplateId.value = null
  templateName.value = ''
  templateDescription.value = ''
  templateTasks.value = ''
  templateError.value = null
}

function startEditTemplate(template: SavedProjectTemplate): void {
  editingTemplateId.value = template.id
  templateName.value = template.name
  templateDescription.value = template.description
  templateTasks.value = template.tasks.join('\n')
  templateError.value = null
}

async function saveTemplate(): Promise<void> {
  feedback.value = null
  templateError.value = null
  const input = {
    name: templateName.value,
    description: templateDescription.value,
    tasks: templateTasks.value
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  }
  const editing = work.templates.find((template) => template.id === editingTemplateId.value)
  const ok = editing ? await work.updateTemplate(editing, input) : await work.createTemplate(input)
  if (ok) {
    feedback.value = editing ? 'Modelo atualizado.' : 'Modelo criado.'
    resetTemplateForm()
  } else {
    templateError.value = work.actionError
  }
}

async function removeTemplate(template: SavedProjectTemplate): Promise<void> {
  if (editingTemplateId.value === template.id) resetTemplateForm()
  feedback.value = null
  listError.value = null
  await toast.removeWithUndo(template, {
    store: work,
    list: () => work.templates,
    remove: () => work.setTemplateState(template, 'deleted'),
    restore: (latest) => work.setTemplateState(latest, 'active'),
    removed: `Modelo ${template.name} enviado para a lixeira.`,
    restored: `Modelo ${template.name} restaurado.`,
  })
}

async function addProject(): Promise<void> {
  feedback.value = null
  formError.value = null
  const template = selectedTemplate.value
  const ok = template
    ? await work.createProjectFromTemplate(template, title.value)
    : await work.createProject({
        title: title.value,
        description: description.value,
        status: status.value,
        priority: priority.value,
        startDate: startDate.value || null,
        dueDate: dueDate.value || null,
      })
  if (ok) {
    title.value = ''
    description.value = ''
    status.value = 'planned'
    priority.value = 'none'
    startDate.value = ''
    dueDate.value = ''
    templateId.value = ''
    feedback.value = template
      ? `Projeto criado com ${template.tasks.length} tarefas.`
      : 'Projeto criado.'
  } else {
    formError.value = work.actionError
  }
}

async function run(action: () => Promise<boolean>, success: string): Promise<void> {
  feedback.value = null
  listError.value = null
  if (await action()) feedback.value = success
  else listError.value = work.actionError
}

function changeStatus(project: Project, value: ProjectStatus): Promise<void> {
  return run(() => work.updateProject(project, { status: value }), 'Status do projeto atualizado.')
}

async function trash(project: Project): Promise<void> {
  feedback.value = null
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
  if (project.startDate) parts.push(`Início ${project.startDate}`)
  if (project.dueDate) parts.push(`Prazo ${project.dueDate}`)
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
    />

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <p v-else-if="!work.ready" role="status" class="text-sm text-muted-foreground">
      Preparando seu espaço…
    </p>
    <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
    <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>

    <section aria-labelledby="novo-projeto" :class="sectionClass" class="space-y-3">
      <h2 id="novo-projeto" :class="sectionTitleClass">Novo projeto</h2>
      <form
        class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        novalidate
        @submit.prevent="addProject"
      >
        <div class="space-y-1 sm:col-span-2">
          <label for="projeto-titulo" class="text-sm font-medium">Nome</label>
          <input id="projeto-titulo" v-model="title" :maxlength="TITLE_MAX" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label for="projeto-status" class="text-sm font-medium">Status</label>
          <select id="projeto-status" v-model="status" :class="fieldClass">
            <option v-for="option in PROJECT_STATUSES" :key="option" :value="option">
              {{ PROJECT_STATUS_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="projeto-prioridade" class="text-sm font-medium">Prioridade</label>
          <select id="projeto-prioridade" v-model="priority" :class="fieldClass">
            <option v-for="option in PRIORITY_OPTIONS" :key="option" :value="option">
              {{ PRIORITY_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="projeto-inicio" class="text-sm font-medium">Início</label>
          <input id="projeto-inicio" v-model="startDate" type="date" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label for="projeto-prazo" class="text-sm font-medium">Prazo</label>
          <input id="projeto-prazo" v-model="dueDate" type="date" :class="fieldClass" />
        </div>
        <div class="space-y-1 sm:col-span-2 lg:col-span-4">
          <label for="projeto-descricao" class="text-sm font-medium">Descrição</label>
          <textarea id="projeto-descricao" v-model="description" :class="areaClass" />
        </div>
        <div class="space-y-1 sm:col-span-2 lg:col-span-4">
          <label for="projeto-modelo" class="text-sm font-medium">Começar com um modelo</label>
          <select
            id="projeto-modelo"
            v-model="templateId"
            :class="fieldClass"
            aria-describedby="projeto-modelo-ajuda"
          >
            <option value="">Sem modelo</option>
            <optgroup label="Prontos">
              <option v-for="template in PROJECT_TEMPLATES" :key="template.id" :value="template.id">
                {{ template.name }}
              </option>
            </optgroup>
            <optgroup v-if="userTemplates.length" label="Meus modelos">
              <option v-for="template in userTemplates" :key="template.id" :value="template.id">
                {{ template.name }}
              </option>
            </optgroup>
          </select>
          <p id="projeto-modelo-ajuda" class="text-xs text-muted-foreground">
            <template v-if="selectedTemplate">
              Cria as tarefas: {{ selectedTemplate.tasks.join(', ') }}. Os campos de status, prazo e
              descrição acima não são usados com modelo.
            </template>
            <template v-else>Escolha um modelo para criar o projeto com tarefas prontas.</template>
          </p>
        </div>
        <div class="sm:col-span-2 lg:col-span-4">
          <Button type="submit" :busy="work.isBusy" :disabled="!work.ready">Criar projeto</Button>
        </div>
      </form>
      <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
    </section>

    <section aria-labelledby="meus-modelos" :class="sectionClass" class="space-y-3">
      <h2 id="meus-modelos" :class="sectionTitleClass">Meus modelos</h2>
      <p class="text-sm text-muted-foreground">
        Um modelo cria um projeto com as tarefas listadas, todas em "A fazer". Escreva uma tarefa
        por linha.
      </p>
      <form class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="saveTemplate">
        <div class="space-y-1">
          <label for="modelo-nome" class="text-sm font-medium">Nome do modelo</label>
          <input
            id="modelo-nome"
            v-model="templateName"
            :maxlength="TITLE_MAX"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label for="modelo-descricao" class="text-sm font-medium">Descrição</label>
          <input id="modelo-descricao" v-model="templateDescription" :class="fieldClass" />
        </div>
        <div class="space-y-1 sm:col-span-2">
          <label for="modelo-tarefas" class="text-sm font-medium">Tarefas</label>
          <textarea id="modelo-tarefas" v-model="templateTasks" rows="5" :class="areaClass" />
        </div>
        <div class="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" :busy="work.isBusy" :disabled="!work.ready">
            {{ editingTemplateId ? 'Salvar modelo' : 'Criar modelo' }}
          </Button>
          <Button v-if="editingTemplateId" variant="ghost" @click="resetTemplateForm">
            Cancelar edição
          </Button>
        </div>
      </form>
      <p v-if="templateError" role="alert" class="text-sm text-destructive">{{ templateError }}</p>
      <ul v-if="userTemplates.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="template in userTemplates"
          :key="template.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <span class="min-w-0 truncate"
            >{{ template.name }} · {{ template.tasks.length }} tarefas</span
          >
          <div class="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="work.isBusy || !work.ready"
              :aria-label="`Editar modelo ${template.name}`"
              @click="startEditTemplate(template)"
            >
              Editar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              :disabled="work.isBusy || !work.ready"
              :aria-label="`Enviar modelo ${template.name} para a lixeira`"
              @click="removeTemplate(template)"
            >
              Lixeira
            </Button>
          </div>
        </li>
      </ul>
      <p v-else :class="emptyClass">Você ainda não criou modelos.</p>
    </section>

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

    <p v-if="work.loading" role="status" class="text-sm text-muted-foreground">
      Carregando projetos…
    </p>
    <p v-else-if="active.length === 0" :class="[sectionClass, emptyClass]">
      Nenhum projeto ainda. Crie um acima e vincule tarefas a ele.
    </p>

    <ul v-else-if="projectView === 'cards'" class="grid gap-4 md:grid-cols-2">
      <li v-for="project in active" :key="project.id" :class="sectionClass" class="space-y-3">
        <div class="flex items-start justify-between gap-3">
          <h2 class="min-w-0 text-lg font-semibold tracking-tight break-words">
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
          <span v-if="project.startDate">Início {{ project.startDate }} · </span>
          <span v-if="project.dueDate">Prazo {{ project.dueDate }}</span>
          <span v-if="!project.startDate && !project.dueDate">Sem datas</span>
        </p>

        <div class="flex flex-wrap items-center gap-2">
          <label class="sr-only" :for="`status-${project.id}`">Status de {{ project.title }}</label>
          <select
            :id="`status-${project.id}`"
            :value="project.status"
            :class="compactFieldClass"
            :disabled="work.isBusy || !work.ready"
            @change="
              changeStatus(project, ($event.target as HTMLSelectElement).value as ProjectStatus)
            "
          >
            <option v-for="option in PROJECT_STATUSES" :key="option" :value="option">
              {{ PROJECT_STATUS_LABEL[option] }}
            </option>
          </select>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Enviar o projeto ${project.title} para a lixeira`"
            :disabled="work.isBusy || !work.ready"
            @click="trash(project)"
          >
            Lixeira
          </Button>
        </div>
        <HistoryPanel
          :title="project.title"
          :load="() => work.loadProjectHistory(project)"
          :describe="describeVersion"
          :restore="(entry) => work.restoreProjectVersion(project, entry)"
          :disabled="work.isBusy || !work.ready"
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
          <h3 class="break-words font-medium">{{ project.title }}</h3>
          <p class="text-xs text-muted-foreground">{{ progressText(project) }}</p>
          <p v-if="project.dueDate" class="text-xs text-muted-foreground">
            Prazo {{ project.dueDate }}
          </p>
          <label class="sr-only" :for="`kanban-status-${project.id}`"
            >Status de {{ project.title }}</label
          >
          <select
            :id="`kanban-status-${project.id}`"
            :value="project.status"
            :class="compactFieldClass"
            :disabled="work.isBusy || !work.ready"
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
                :disabled="work.isBusy || !work.ready"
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
            <td class="p-3 text-muted-foreground">{{ project.dueDate ?? 'Sem prazo' }}</td>
            <td class="p-3 text-muted-foreground">{{ progressText(project) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
