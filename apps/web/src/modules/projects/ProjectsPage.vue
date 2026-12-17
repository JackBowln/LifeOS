<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  PROJECT_STATUSES,
  TITLE_MAX,
  type Priority,
  type Project,
  type ProjectStatus,
} from '@lifeos/contracts'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL, projectProgress } from '@/core/work/work.logic'
import { PROJECT_TEMPLATES, findProjectTemplate } from '@/core/work/project-templates'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { fieldClass, areaClass } from '@/shared/ui/field.variants'

useWorkspaceData()
const work = useWorkStore()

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

const selectedTemplate = computed(() => findProjectTemplate(templateId.value))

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

function trash(project: Project): Promise<void> {
  return run(() => work.setProjectState(project, 'deleted'), 'Projeto enviado para a lixeira.')
}

function progressOf(project: Project) {
  return projectProgress(project.id, work.tasks)
}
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

    <section
      aria-labelledby="novo-projeto"
      class="space-y-3 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="novo-projeto" class="text-base font-semibold">Novo projeto</h2>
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
            <option v-for="template in PROJECT_TEMPLATES" :key="template.id" :value="template.id">
              {{ template.name }}
            </option>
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
          <Button type="submit" :disabled="work.isBusy || !work.ready">Criar projeto</Button>
        </div>
      </form>
      <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
    </section>

    <p v-if="work.loading" role="status" class="text-sm text-muted-foreground">
      Carregando projetos…
    </p>
    <p
      v-else-if="active.length === 0"
      class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
    >
      Nenhum projeto ainda. Crie um acima e vincule tarefas a ele.
    </p>

    <ul v-else class="grid gap-3 md:grid-cols-2">
      <li
        v-for="project in active"
        :key="project.id"
        class="space-y-3 rounded-lg border border-border bg-card p-5"
      >
        <div class="flex items-start justify-between gap-3">
          <h2 class="min-w-0 break-words text-base font-semibold">{{ project.title }}</h2>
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
            :class="fieldClass"
            class="h-8 w-auto text-xs"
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
      </li>
    </ul>
  </div>
</template>
