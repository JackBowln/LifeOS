<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  PRIORITIES,
  TASK_STATUSES,
  type Priority,
  type Recurrence,
  type TaskDraft,
  type TaskStatus,
} from '@lifeos/contracts'
import { useWorkStore } from '@/core/work/work.store'
import { PRIORITY_LABEL, STATUS_LABEL, describeRecurrence } from '@/core/work/work.logic'
import { fieldClass } from '@/shared/ui/field.variants'

/** Campos curtos da tarefa, iguais ao criar e na folha de detalhes. Quem usa decide quando gravar. */
type Fields = Pick<
  TaskDraft,
  'status' | 'priority' | 'projectId' | 'estimateMinutes' | 'recurrence'
>

const props = defineProps<{ idPrefix: string; values: Fields; disabled?: boolean }>()
const emit = defineEmits<{ change: [changes: Partial<Fields>] }>()

const work = useWorkStore()
/** O projeto atual continua na lista mesmo arquivado: sem ele, o campo pareceria vazio. */
const projects = computed(() =>
  work.projects.filter(
    (project) => project.state === 'active' || project.id === props.values.projectId,
  ),
)
const UNITS: Recurrence['unit'][] = ['day', 'week', 'month']

const valueOf = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value

/** O que está sendo digitado: sem isto, os dados que chegam no meio apagariam o campo. */
const estimate = ref('')
watch(
  () => props.values.estimateMinutes,
  (minutes) => (estimate.value = String(minutes ?? '')),
  { immediate: true },
)

function setEstimate(): void {
  const value = estimate.value.trim()
  emit('change', { estimateMinutes: value ? Number(value) : null })
}

function setUnit(event: Event): void {
  const unit = valueOf(event) as '' | Recurrence['unit']
  emit('change', { recurrence: unit ? { unit, interval: 1 } : null })
}
</script>

<template>
  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <div class="space-y-1">
      <label :for="`${idPrefix}-status`" class="text-sm font-medium">Coluna</label>
      <select
        :id="`${idPrefix}-status`"
        :value="values.status"
        :class="fieldClass"
        :disabled="disabled"
        @change="emit('change', { status: valueOf($event) as TaskStatus })"
      >
        <option v-for="status in TASK_STATUSES" :key="status" :value="status">
          {{ STATUS_LABEL[status] }}
        </option>
      </select>
    </div>
    <div class="space-y-1">
      <label :for="`${idPrefix}-prioridade`" class="text-sm font-medium">Prioridade</label>
      <select
        :id="`${idPrefix}-prioridade`"
        :value="values.priority"
        :class="fieldClass"
        :disabled="disabled"
        @change="emit('change', { priority: valueOf($event) as Priority })"
      >
        <option v-for="priority in PRIORITIES" :key="priority" :value="priority">
          {{ PRIORITY_LABEL[priority] }}
        </option>
      </select>
    </div>
    <div class="space-y-1">
      <label :for="`${idPrefix}-projeto`" class="text-sm font-medium">Projeto</label>
      <select
        :id="`${idPrefix}-projeto`"
        :value="values.projectId ?? ''"
        :class="fieldClass"
        :disabled="disabled"
        @change="emit('change', { projectId: valueOf($event) || null })"
      >
        <option value="">Nenhum</option>
        <option v-for="project in projects" :key="project.id" :value="project.id">
          {{ project.title }}
        </option>
      </select>
    </div>
    <div class="space-y-1">
      <label :for="`${idPrefix}-repeticao`" class="text-sm font-medium">Repetir</label>
      <select
        :id="`${idPrefix}-repeticao`"
        :value="values.recurrence?.unit ?? ''"
        :class="fieldClass"
        :disabled="disabled"
        @change="setUnit"
      >
        <option value="">Não repete</option>
        <option v-for="unit in UNITS" :key="unit" :value="unit">
          {{ describeRecurrence({ unit, interval: 1 }) }}
        </option>
      </select>
    </div>
    <div class="space-y-1">
      <label :for="`${idPrefix}-estimativa`" class="text-sm font-medium">Minutos estimados</label>
      <input
        :id="`${idPrefix}-estimativa`"
        type="number"
        min="0"
        max="100000"
        inputmode="numeric"
        :value="estimate"
        :class="fieldClass"
        :readonly="disabled"
        @input="estimate = valueOf($event)"
        @change="setEstimate"
      />
    </div>
  </div>
</template>
