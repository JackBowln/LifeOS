<script setup lang="ts">
import { computed, ref } from 'vue'
import { DESCRIPTION_MAX, TITLE_MAX, type TaskDraft, type TaskStatus } from '@lifeos/contracts'
import { useWorkStore } from '@/core/work/work.store'
import { useSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import TaskFields from './TaskFields.vue'

/** Nova tarefa em folha (ADR-135): título e prazo à vista, o restante em Mais opções. */
const emit = defineEmits<{ created: [status: TaskStatus] }>()
const work = useWorkStore()

function emptyDraft(status: TaskStatus): TaskDraft {
  return {
    title: '',
    description: '',
    status,
    priority: 'none',
    projectId: null,
    dueDate: null,
    estimateMinutes: null,
    recurrence: null,
  }
}
const draft = ref(emptyDraft('todo'))
let initial = JSON.stringify(draft.value)
const dirty = computed(() => JSON.stringify(draft.value) !== initial)
const error = ref<string | null>(null)
const { open: isOpen, dismiss } = useSheet(() => dirty.value)

/** Chamada de novo com a folha aberta, não mexe no que já foi digitado. */
function open(status: TaskStatus = 'todo'): void {
  if (isOpen.value) return
  draft.value = emptyDraft(status)
  initial = JSON.stringify(draft.value)
  error.value = null
  isOpen.value = true
}

async function submit(): Promise<void> {
  error.value = null
  if (!(await work.createTask(draft.value))) {
    error.value = work.actionError
    return
  }
  isOpen.value = false
  emit('created', draft.value.status)
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    title="Nova tarefa"
    submit-label="Adicionar tarefa"
    :dirty="dirty"
    :busy="work.isBusy"
    :disabled="!work.ready"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="space-y-1">
      <label for="tarefa-titulo" class="text-sm font-medium">Título</label>
      <input
        id="tarefa-titulo"
        v-model="draft.title"
        :maxlength="TITLE_MAX"
        autocomplete="off"
        :class="fieldClass"
      />
    </div>
    <div class="space-y-1">
      <label for="tarefa-prazo" class="text-sm font-medium">Prazo</label>
      <input
        id="tarefa-prazo"
        type="date"
        :value="draft.dueDate ?? ''"
        :class="fieldClass"
        @input="draft.dueDate = ($event.target as HTMLInputElement).value || null"
      />
    </div>
    <details>
      <summary class="cursor-pointer py-2 text-sm font-medium">Mais opções</summary>
      <div class="mt-2 space-y-3">
        <TaskFields id-prefix="tarefa" :values="draft" @change="Object.assign(draft, $event)" />
        <div class="space-y-1">
          <label for="tarefa-descricao" class="text-sm font-medium">Descrição</label>
          <textarea
            id="tarefa-descricao"
            v-model="draft.description"
            rows="3"
            :maxlength="DESCRIPTION_MAX"
            aria-describedby="tarefa-descricao-contagem"
            :class="areaClass"
          />
          <p id="tarefa-descricao-contagem" class="text-xs text-muted-foreground">
            {{ draft.description.length }} de {{ DESCRIPTION_MAX }} caracteres
          </p>
        </div>
      </div>
    </details>
  </FormSheet>
</template>
