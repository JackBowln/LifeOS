<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import {
  PROJECT_STATUSES,
  TITLE_MAX,
  type Priority,
  type Project,
  type ProjectStatus,
} from '@lifeos/contracts'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { PROJECT_TEMPLATES, findProjectTemplate } from '@/core/work/project-templates'
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL } from '@/core/work/work.logic'
import { useWorkStore } from '@/core/work/work.store'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

/** Cria um projeto, em branco ou com um modelo, ou edita um que já existe (LIFE-103). */
const work = useWorkStore()
const toast = useToastStore()

const PRIORITY_OPTIONS: Priority[] = ['none', 'low', 'medium', 'high']

const editing = shallowRef<Project | null>(null)
const title = ref('')
const description = ref('')
const status = ref<ProjectStatus>('planned')
const priority = ref<Priority>('none')
const startDate = ref('')
const dueDate = ref('')
const templateId = ref('')
const error = ref<string | null>(null)

const userTemplates = computed(() =>
  work.templates.filter((template) => template.state === 'active'),
)
const selectedTemplate = computed(
  () =>
    findProjectTemplate(templateId.value) ??
    userTemplates.value.find((template) => template.id === templateId.value) ??
    null,
)

const draft = () => ({
  title: title.value,
  description: description.value,
  status: status.value,
  priority: priority.value,
  startDate: startDate.value || null,
  dueDate: dueDate.value || null,
})
const { open: isOpen, dirty, dismiss, show } = useDraftSheet(() => [draft(), templateId.value])

function open(project: Project | null = null): void {
  if (isOpen.value) return
  editing.value = project
  title.value = project?.title ?? ''
  description.value = project?.description ?? ''
  status.value = project?.status ?? 'planned'
  priority.value = project?.priority ?? 'none'
  startDate.value = project?.startDate ?? ''
  dueDate.value = project?.dueDate ?? ''
  templateId.value = ''
  error.value = null
  show()
}

async function submit(): Promise<void> {
  error.value = null
  const template = selectedTemplate.value
  const ok = editing.value
    ? await work.updateProject(editing.value, draft())
    : template
      ? await work.createProjectFromTemplate(template, title.value)
      : await work.createProject(draft())
  if (!ok) {
    error.value = work.actionError
    return
  }
  isOpen.value = false
  toast.show({
    text: editing.value
      ? 'Projeto salvo.'
      : template
        ? `Projeto criado com ${template.tasks.length} tarefas.`
        : 'Projeto criado.',
  })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar projeto' : 'Novo projeto'"
    :submit-label="editing ? 'Salvar projeto' : 'Criar projeto'"
    :dirty="dirty"
    :busy="work.isBusy"
    :disabled="!work.ready"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="space-y-1">
      <label for="projeto-titulo" class="text-sm font-medium">Nome</label>
      <input
        id="projeto-titulo"
        v-model="title"
        autocomplete="off"
        :maxlength="TITLE_MAX"
        :class="fieldClass"
      />
    </div>
    <div v-if="!editing" class="space-y-1">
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
          Cria as tarefas: {{ selectedTemplate.tasks.join(', ') }}. Datas e status você ajusta
          depois, em Editar projeto.
        </template>
        <template v-else>Escolha um modelo para criar o projeto com tarefas prontas.</template>
      </p>
    </div>
    <!-- Com modelo, estes campos não seriam gravados: somem em vez de enganar. -->
    <template v-if="!selectedTemplate">
      <div class="grid grid-cols-2 gap-3">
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
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1">
          <label for="projeto-inicio" class="text-sm font-medium">Início</label>
          <input id="projeto-inicio" v-model="startDate" type="date" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label for="projeto-prazo" class="text-sm font-medium">Prazo</label>
          <input id="projeto-prazo" v-model="dueDate" type="date" :class="fieldClass" />
        </div>
      </div>
      <div class="space-y-1">
        <label for="projeto-descricao" class="text-sm font-medium">Descrição</label>
        <textarea id="projeto-descricao" v-model="description" :class="areaClass" />
      </div>
    </template>
  </FormSheet>
</template>
