<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { isTaskDone, type Task } from '@lifeos/contracts'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { todayIn } from '@/core/work/work.logic'
import { buildIcs, parseIcs, type IcsImportedEvent, type IcsOutEvent } from '@/core/calendar/ics'
import { busyMinutesOn, planDay } from '@/core/calendar/planner'
import { zonedToUtc } from '@/core/calendar/zone'
import { env } from '@/core/config/env'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

useWorkspaceData()
const work = useWorkStore()
const preferences = usePreferencesStore()

const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const planDate = ref(todayIn(timeZone.value))
/** Blocos que o usuário recusou nesta data. Os demais estão aceitos por padrão. */
const rejected = ref<string[]>([])
/** Compromissos importados: só para pré-visualização, nunca gravados. */
const imported = ref<IcsImportedEvent[]>([])
const importSkipped = ref(0)
const importError = ref<string | null>(null)
const notice = ref<string | null>(null)

watch(planDate, () => {
  rejected.value = []
})

function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

const busy = computed(() => busyMinutesOn(imported.value, planDate.value, timeZone.value))
const plan = computed(() =>
  planDay(
    work.tasks.filter((task) => task.state === 'active'),
    busy.value,
  ),
)
const acceptedBlocks = computed(() =>
  plan.value.blocks.filter((block) => !rejected.value.includes(block.taskId)),
)
const dueTasks = computed<Task[]>(() =>
  work.tasks.filter(
    (task) => task.state === 'active' && !isTaskDone(task) && task.dueDate !== null,
  ),
)

function toggleBlock(taskId: string, accepted: boolean): void {
  rejected.value = accepted
    ? rejected.value.filter((id) => id !== taskId)
    : [...rejected.value, taskId]
}

function download(fileName: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function exportBlocks(): void {
  const events: IcsOutEvent[] = acceptedBlocks.value.map((block) => ({
    uid: `bloco-${planDate.value}-${block.taskId}@lifeos`,
    summary: block.title,
    allDay: false,
    start: zonedToUtc(planDate.value, block.start, timeZone.value),
    end: zonedToUtc(planDate.value, block.end, timeZone.value),
  }))
  download(`blocos-${planDate.value}.ics`, buildIcs(events, new Date()))
  notice.value = `Arquivo com ${events.length} ${events.length === 1 ? 'bloco' : 'blocos'} baixado.`
}

function exportDueDates(): void {
  const events: IcsOutEvent[] = dueTasks.value.map((task) => ({
    uid: `prazo-${task.id}@lifeos`,
    summary: task.title,
    allDay: true,
    date: task.dueDate ?? planDate.value,
  }))
  download('prazos.ics', buildIcs(events, new Date()))
  notice.value = `Arquivo com ${events.length} ${events.length === 1 ? 'prazo' : 'prazos'} baixado.`
}

async function readImport(event: Event): Promise<void> {
  importError.value = null
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const result = parseIcs(await file.text(), timeZone.value)
    imported.value = result.events
    importSkipped.value = result.skipped
    if (result.events.length === 0) importError.value = 'Nenhum evento válido neste arquivo.'
  } catch {
    importError.value = 'Não foi possível ler este arquivo.'
  }
}

function clearImport(): void {
  imported.value = []
  importSkipped.value = 0
  importError.value = null
}

function whenLabel(item: IcsImportedEvent): string {
  if (item.allDay) return item.date ?? ''
  return item.start ? formatDateTime(item.start.toISOString(), timeZone.value) : ''
}
</script>

<template>
  <section
    aria-labelledby="planejamento"
    class="space-y-5 rounded-lg border border-border bg-card p-5"
  >
    <h2 id="planejamento" class="text-base font-semibold">Planejar o dia e arquivos ICS</h2>
    <p class="text-sm text-muted-foreground">
      Os blocos abaixo são sugestões: nada é gravado no calendário. Para levá-los a outro
      calendário, baixe o arquivo ICS. O arquivo importado só é mostrado aqui e desconta os horários
      ocupados do dia.
    </p>

    <div class="flex flex-wrap items-end gap-3">
      <div class="space-y-1">
        <label for="plano-dia" class="text-sm font-medium">Dia a planejar</label>
        <input id="plano-dia" v-model="planDate" type="date" :class="fieldClass" />
      </div>
      <p class="text-xs text-muted-foreground">
        Janela de 09:00 às 18:00, pausa de 10 min entre blocos, até 6 h de trabalho.
      </p>
    </div>

    <div class="space-y-2">
      <h3 class="text-sm font-semibold">Blocos sugeridos</h3>
      <ol v-if="plan.blocks.length > 0" class="space-y-2 text-sm" aria-label="Blocos sugeridos">
        <li v-for="block in plan.blocks" :key="block.taskId" class="flex items-center gap-3">
          <input
            type="checkbox"
            :checked="!rejected.includes(block.taskId)"
            :aria-label="`Aceitar bloco ${block.title}`"
            @change="toggleBlock(block.taskId, ($event.target as HTMLInputElement).checked)"
          />
          <span class="tabular-nums text-muted-foreground"
            >{{ hhmm(block.start) }}–{{ hhmm(block.end) }}</span
          >
          <span class="min-w-0 truncate">{{ block.title }}</span>
        </li>
      </ol>
      <p v-else class="text-sm text-muted-foreground">
        Nenhuma tarefa aberta com estimativa cabe neste dia.
      </p>
      <p v-if="plan.unscheduled.length > 0" class="text-xs text-muted-foreground">
        Não encaixadas: {{ plan.unscheduled.map((task) => task.title).join(', ') }}
      </p>
      <Button
        variant="outline"
        size="sm"
        :disabled="acceptedBlocks.length === 0"
        @click="exportBlocks"
      >
        Baixar blocos aceitos (.ics)
      </Button>
    </div>

    <div class="space-y-2 border-t border-border pt-4">
      <h3 class="text-sm font-semibold">Prazos em arquivo</h3>
      <p class="text-xs text-muted-foreground">
        Gera um evento de dia inteiro para cada tarefa aberta com prazo. Os prazos não viram eventos
        automaticamente.
      </p>
      <Button variant="outline" size="sm" :disabled="dueTasks.length === 0" @click="exportDueDates">
        Baixar prazos (.ics)
      </Button>
    </div>

    <div class="space-y-2 border-t border-border pt-4">
      <h3 class="text-sm font-semibold">Importar um arquivo ICS</h3>
      <div class="space-y-1">
        <label for="ics-arquivo" class="text-sm font-medium">Arquivo .ics</label>
        <input
          id="ics-arquivo"
          type="file"
          accept=".ics,text/calendar"
          class="block text-sm"
          @change="readImport"
        />
      </div>
      <p v-if="importError" role="alert" class="text-sm text-destructive">{{ importError }}</p>
      <div v-if="imported.length > 0" class="space-y-2">
        <p class="text-sm" role="status">
          {{ imported.length }} {{ imported.length === 1 ? 'evento lido' : 'eventos lidos' }}
          <span v-if="importSkipped > 0">, {{ importSkipped }} ignorado(s)</span>. Pré-visualização:
          nada foi gravado.
        </p>
        <ul class="divide-y divide-border rounded-md border border-border text-sm">
          <li
            v-for="(item, index) in imported"
            :key="`${item.uid}-${index}`"
            class="flex flex-wrap justify-between gap-2 p-2"
          >
            <span class="min-w-0 truncate">{{ item.title }}</span>
            <span class="text-xs text-muted-foreground">{{ whenLabel(item) }}</span>
          </li>
        </ul>
        <Button variant="ghost" size="sm" @click="clearImport">Limpar importação</Button>
      </div>
    </div>

    <p v-if="notice" role="status" class="text-sm text-success">{{ notice }}</p>
  </section>
</template>
