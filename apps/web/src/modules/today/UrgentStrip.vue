<script setup lang="ts">
import { computed } from 'vue'
import { Check } from 'lucide-vue-next'
import type { Task } from '@lifeos/contracts'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useToastStore } from '@/core/ui/toast.store'
import { compareTasks, dueStateOf, nextDueDate } from '@/core/work/work.logic'
import { useWorkStore } from '@/core/work/work.store'
import Button from '@/shared/ui/Button.vue'
import Carousel from '@/shared/ui/Carousel.vue'
import { sectionClass } from '@/shared/ui/section.variants'
import { dateText } from '@/shared/lib/format'

/** Até 5 tarefas atrasadas ou de hoje, a mais antiga primeiro e, no mesmo dia, a de maior prioridade, com concluir em um toque. */
const props = defineProps<{ today: string; editing: boolean }>()
const work = useWorkStore()
const spaces = useSpacesStore()
const toast = useToastStore()

const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')
const urgent = computed(() =>
  work.tasks
    .filter(
      (task) =>
        task.state === 'active' && ['overdue', 'today'].includes(dueStateOf(task, props.today)),
    )
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || compareTasks(a, b))
    .slice(0, 5),
)

function complete(task: Task): void {
  const next = task.recurrence && task.dueDate && nextDueDate(task.dueDate, task.recurrence)
  void toast.removeWithUndo(task, {
    store: work,
    list: () => work.tasks,
    remove: () => work.toggleDone(task),
    restore: (latest) => work.undoCompletion(latest, task),
    removed: next
      ? `Concluída. Próxima ocorrência em ${dateText(next)}.`
      : `"${task.title}" concluída.`,
    restored: 'Tarefa reaberta.',
  })
}
</script>

<template>
  <Carousel v-if="urgent.length" label="Tarefas atrasadas e para hoje">
    <li
      v-for="task in urgent"
      :key="task.id"
      :class="editing ? 'rounded-xl bg-muted p-2 @3xs:p-4' : sectionClass"
      class="flex min-w-0 basis-full flex-col items-start gap-2 @3xs:basis-[85%] @md:basis-[calc(50%-0.375rem)]"
    >
      <span
        class="rounded-sm px-2 py-0.5 text-xs font-medium"
        :class="
          dueStateOf(task, today) === 'overdue'
            ? 'bg-destructive text-destructive-foreground'
            : 'bg-accent text-accent-foreground'
        "
      >
        {{
          dueStateOf(task, today) === 'overdue'
            ? `Atrasada: ${dateText(task.dueDate ?? '')}`
            : 'Hoje'
        }}
      </span>
      <p class="line-clamp-2 w-full text-sm font-medium break-words" :title="task.title">
        {{ task.title }}
      </p>
      <Button
        v-if="canEdit"
        variant="outline"
        size="sm"
        class="mt-auto"
        :aria-label="`Concluir ${task.title}`"
        :busy="work.isBusy"
        @click="complete(task)"
      >
        <Check class="size-4" aria-hidden="true" />
        Concluir
      </Button>
    </li>
  </Carousel>
  <p v-else class="text-sm text-muted-foreground">Nada atrasado nem para hoje.</p>
  <p v-if="work.invalidCount > 0" class="text-xs text-muted-foreground">
    {{ work.invalidCount }} item(ns) não puderam ser lidos e foram ignorados.
  </p>
</template>
