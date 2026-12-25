<script setup lang="ts">
import type { Task } from '@lifeos/contracts'
import { CalendarClock, Check, CloudOff, Flag, Repeat, RotateCcw } from 'lucide-vue-next'
import AttachmentThumb from '@/core/attachments/AttachmentThumb.vue'
import { PRIORITY_LABEL, describeRecurrence, taskProgress } from '@/core/work/work.logic'
import Button from '@/shared/ui/Button.vue'
import type { CardPrefs } from './kanban-card-prefs'
import { LABEL_TONE } from './task-labels'

/**
 * Cartão do quadro (ADR-135): só o que ajuda a decidir. O título é o botão que abre a folha, com a
 * área esticada por cima do cartão; os outros controles ficam acima dela.
 */
defineProps<{
  task: Task
  prefs: CardPrefs
  project?: string
  due: { text: string; tone: string } | null
  /** Títulos das tarefas que precisam vir antes. */
  blockers: string[]
  canEdit: boolean
  busy: boolean
  /** Alteração na fila, esperando a conexão. */
  pending: boolean
}>()
const emit = defineEmits<{ open: []; toggle: [] }>()
defineSlots<{ handle(): unknown; menu(): unknown }>()
</script>

<template>
  <article
    class="relative rounded-xl border border-transparent bg-card text-sm transition-[opacity,transform] duration-150 motion-reduce:transition-none dark:border-border"
    :class="prefs.density === 'compact' ? 'space-y-1 p-2' : 'space-y-2 p-2.5'"
  >
    <AttachmentThumb
      v-if="prefs.fields.cover && task.cover"
      :attachment="task.cover"
      :alt="`Capa de ${task.title}`"
    />
    <ul
      v-if="prefs.fields.labels && task.labels.length > 0"
      class="flex flex-wrap gap-1"
      aria-label="Etiquetas"
    >
      <li
        v-for="label in task.labels"
        :key="label.name"
        class="max-w-full break-words rounded-sm border border-current px-1.5 text-xs font-medium"
        :class="LABEL_TONE[label.color]"
      >
        {{ label.name }}
      </li>
    </ul>
    <div class="flex items-start gap-1">
      <slot name="handle" />
      <h3 class="min-w-0 flex-1 font-medium">
        <button
          type="button"
          data-abrir
          class="w-full break-words text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
          :class="task.status === 'done' ? 'text-muted-foreground line-through' : ''"
          @click="emit('open')"
        >
          {{ task.title }}
        </button>
      </h3>
      <div v-if="canEdit" class="relative -my-1 -mr-1"><slot name="menu" /></div>
    </div>
    <div
      v-if="prefs.fields.progress && taskProgress(task)"
      class="flex items-center gap-2 text-xs text-muted-foreground"
    >
      <div
        role="progressbar"
        class="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="taskProgress(task)?.percent"
        :aria-valuetext="taskProgress(task)?.text"
        :aria-label="`Progresso de ${task.title}`"
      >
        <div class="h-full bg-primary" :style="{ width: `${taskProgress(task)?.percent ?? 0}%` }" />
      </div>
      <span class="tabular-nums">{{ taskProgress(task)?.text }}</span>
    </div>
    <p v-if="blockers.length > 0" class="break-words text-xs text-destructive">
      Bloqueada por: {{ blockers.join(', ') }}
    </p>
    <div class="flex items-end gap-2">
      <p
        class="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 self-center text-xs text-muted-foreground"
      >
        <span
          v-if="prefs.fields.priority && task.priority !== 'none'"
          class="inline-flex items-center gap-1"
        >
          <Flag class="size-3.5 shrink-0" aria-hidden="true" />{{ PRIORITY_LABEL[task.priority] }}
        </span>
        <span v-if="prefs.fields.project && project" class="min-w-0 break-words">{{
          project
        }}</span>
        <span
          v-if="prefs.fields.due && due"
          class="inline-flex items-start gap-1 font-medium"
          :class="due.tone"
        >
          <CalendarClock class="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>{{ due.text }}</span>
        </span>
        <span
          v-if="prefs.fields.recurrence && task.recurrence"
          class="inline-flex items-center gap-1"
        >
          <Repeat class="size-3.5 shrink-0" aria-hidden="true" />{{
            describeRecurrence(task.recurrence)
          }}</span
        >
        <span v-if="pending" class="inline-flex items-center gap-1">
          <CloudOff class="size-3.5 shrink-0" aria-hidden="true" />Espera o envio
        </span>
      </p>
      <Button
        v-if="canEdit"
        variant="outline"
        size="icon-sm"
        class="relative -mr-1 -mb-1 shrink-0"
        :title="task.status === 'done' ? 'Reabrir' : 'Concluir'"
        :aria-label="`${task.status === 'done' ? 'Reabrir' : 'Concluir'} ${task.title}`"
        :disabled="busy || (task.status !== 'done' && blockers.length > 0)"
        @click="emit('toggle')"
      >
        <RotateCcw v-if="task.status === 'done'" class="size-4" aria-hidden="true" />
        <Check v-else class="size-4" aria-hidden="true" />
      </Button>
    </div>
  </article>
</template>
