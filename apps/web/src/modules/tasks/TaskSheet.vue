<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import {
  TITLE_MAX,
  type Task,
  type TaskCard,
  type TaskDraft,
  type TaskLabel,
  type TaskVersion,
} from '@lifeos/contracts'
import { Check, RotateCcw } from 'lucide-vue-next'
import RecordLinks from '@/core/links/RecordLinks.vue'
import { useWorkStore } from '@/core/work/work.store'
import { STATUS_LABEL, blockersOf } from '@/core/work/work.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSheet } from '@/core/ui/useSheet'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import HistoryPanel from '@/shared/ui/HistoryPanel.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { subsectionClass } from '@/shared/ui/section.variants'
import { completionMessage } from './task-messages'
import TaskCardDetails from './TaskCardDetails.vue'
import TaskDescription from './TaskDescription.vue'
import TaskFields from './TaskFields.vue'

/**
 * Folha com todos os detalhes da tarefa (ADR-135). Cada campo grava sozinho, como na tabela: não há
 * Salvar geral, e a conferência de versão e a fila sem conexão continuam as do store.
 */
const props = defineProps<{
  canEdit: boolean
  /** Ações que se veem na tela de trás, como a lixeira: a folha fecha antes. */
  menu: (task: Task) => { label: string; run: () => unknown }[]
}>()

const work = useWorkStore()
const preferences = usePreferencesStore()

const taskId = ref<string | null>(null)
const activeTask = (id: string | null) =>
  work.tasks.find((item) => item.id === id && item.state === 'active')
const live = computed(() => activeTask(taskId.value))
/** O último estado visto: se a tarefa sumir, o que foi digitado continua na tela para copiar. */
const task = shallowRef<Task | null>(null)
const editable = computed(() => props.canEdit && Boolean(live.value))

const title = ref('')
const descriptionDirty = ref(false)
const detailsDirty = ref(false)
const dirty = computed(
  () => title.value !== task.value?.title || descriptionDirty.value || detailsDirty.value,
)
const error = ref<string | null>(null)
const feedback = ref<string | null>(null)
const saving = ref(false)
const changedElsewhere = ref(false)
/** Muda quando uma gravação falha, para redesenhar os campos. */
const attempt = ref(0)
const { open: isOpen, dismiss } = useSheet(() => dirty.value)

/** Versões que esta folha gravou, para reconhecer as que vieram de outro lugar. */
const ownVersions = new Set<number>()

watch(
  live,
  (next) => {
    const previous = task.value
    if (!next || !previous || next === previous) return
    if (next.version !== previous.version && !ownVersions.has(next.version))
      changedElsewhere.value = true
    if (title.value === previous.title) title.value = next.title
    task.value = next
  },
  { flush: 'sync' },
)

function open(id: string): void {
  if (isOpen.value) return
  const found = activeTask(id)
  if (!found) return
  taskId.value = id
  task.value = found
  title.value = found.title
  descriptionDirty.value = false
  detailsDirty.value = false
  error.value = null
  feedback.value = null
  changedElsewhere.value = false
  ownVersions.clear()
  isOpen.value = true
}

/** Espera a tarefa gravada chegar ao store: a próxima gravação parte dela. */
function settled(before: Task): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      stop()
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, 2000)
    const arrived = () => activeTask(before.id)?.updatedAt !== before.updatedAt
    const stop = watch(arrived, (value) => value && finish())
    if (arrived()) finish()
  })
}

/**
 * Uma gravação por vez: sair de um campo direto para outro não pode gravar sobre a versão velha.
 * O id vem de quem pede: o envio de uma capa pode terminar com outra tarefa aberta.
 */
let queue: Promise<unknown> = Promise.resolve()
function act(
  action: (current: Task) => Promise<boolean>,
  success: string,
  id = taskId.value,
): Promise<boolean> {
  const result = queue.then(async () => {
    const current = activeTask(id)
    if (!current) return false
    const here = () => id === taskId.value
    saving.value = true
    feedback.value = null
    error.value = null
    if (here()) ownVersions.add(current.version + 1)
    const ok = await action(current)
    if (ok) await settled(current)
    if (here()) {
      if (ok) feedback.value = success
      else {
        ownVersions.delete(current.version + 1)
        error.value = work.actionError
        // O campo volta a mostrar o que está gravado.
        attempt.value += 1
      }
    }
    saving.value = false
    return ok
  })
  queue = result
  return result
}

const update = (changes: Partial<TaskDraft>, success: string) =>
  act((current) => work.updateTask(current, changes), success)

async function saveTitle(): Promise<void> {
  const next = title.value.trim()
  if (next === task.value?.title) title.value = next
  else if (await update({ title: next }, 'Título atualizado.')) title.value = next
}

function saveField(changes: Partial<TaskDraft>): void {
  const current = task.value
  const done = changes.status === 'done' && current?.status !== 'done'
  void update(changes, done && current ? completionMessage(current) : 'Alteração salva.')
}

/** Digitar o ano passa por 0002, 0020 e 0202, que já são datas válidas: espera os quatro dígitos. */
function saveDue(event: Event): void {
  const { value } = event.target as HTMLInputElement
  if (value === '' || value >= '1000') saveField({ dueDate: value || null })
}

const blocked = computed(
  () =>
    task.value !== null &&
    task.value.status !== 'done' &&
    blockersOf(task.value, work.tasks).length > 0,
)

function toggle(current: Task): void {
  void act(
    work.toggleDone,
    current.status === 'done' ? 'Tarefa reaberta.' : completionMessage(current),
  )
}

const menuItems = computed(() =>
  live.value
    ? props.menu(live.value).map((item) => ({
        ...item,
        run: async () => {
          if (await dismiss()) await item.run()
        },
      }))
    : [],
)

const cardSaver = (id: string) => (changes: Partial<TaskCard>, success: string) =>
  act((current) => work.setCard(current, changes), success, id)

/** Etiquetas em uso no espaço, uma por nome. */
const knownLabels = computed<TaskLabel[]>(() => [
  ...new Map(
    work.tasks.flatMap((item) => item.labels).map((label) => [label.name, label]),
  ).values(),
])

const others = computed(() =>
  work.tasks.filter((item) => item.state === 'active' && item.id !== taskId.value),
)

function toggleDependency(otherId: string, checked: boolean): void {
  void act(
    (current) =>
      work.setDependencies(
        current,
        checked
          ? [...current.blockedBy, otherId]
          : current.blockedBy.filter((blocker) => blocker !== otherId),
      ),
    'Dependências salvas.',
  )
}

function describeVersion(entry: TaskVersion): string {
  const when = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: preferences.prefs.timeZone || 'Europe/Lisbon',
  }).format(new Date(entry.updatedAt))
  return `Versão ${entry.version} · ${entry.title} · ${STATUS_LABEL[entry.status]} · ${when}`
}

const restore = (entry: TaskVersion) =>
  act((current) => work.restoreTaskVersion(current, entry), `Versão ${entry.version} restaurada.`)

/**
 * O foco volta ao cartão da tarefa, mesmo redesenhado em outra coluna. Vindo da busca, a biblioteca
 * guardaria o que tinha o foco enquanto ela ainda se fechava.
 */
function returnFocus(event: Event): void {
  const card = document.querySelector<HTMLElement>(
    `[data-cartao="${CSS.escape(taskId.value ?? '')}"] [data-abrir]`,
  )
  if (!card?.checkVisibility()) return
  event.preventDefault()
  card.focus()
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    title="Detalhes da tarefa"
    :dirty="dirty"
    :error="error"
    @closed="returnFocus"
    @dismiss="dismiss"
  >
    <div v-if="task" class="space-y-4 pb-1">
      <p v-if="!live" role="alert" class="text-sm font-medium text-destructive">
        Esta tarefa não está mais disponível: foi para a lixeira ou saiu deste espaço. Copie o que
        precisar antes de fechar.
      </p>
      <p v-else-if="changedElsewhere" role="status" class="text-sm font-medium text-warning">
        Esta tarefa mudou em outro lugar agora. O que você digitou e não salvou continua aqui.
      </p>
      <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
      <p v-if="!canEdit" class="text-sm text-muted-foreground">
        Seu papel neste espaço é de leitor: você vê a tarefa, mas não a altera.
      </p>

      <div v-if="live && canEdit" class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" :disabled="saving || blocked" @click="toggle(live)">
          <RotateCcw v-if="live.status === 'done'" class="size-4" aria-hidden="true" />
          <Check v-else class="size-4" aria-hidden="true" />
          {{ live.status === 'done' ? 'Reabrir' : 'Concluir' }}
        </Button>
        <ActionMenu :label="`Mais ações de ${live.title}`" :items="menuItems" />
      </div>

      <div class="space-y-1">
        <label for="detalhe-titulo" class="text-sm font-medium">Título</label>
        <input
          id="detalhe-titulo"
          v-model="title"
          :maxlength="TITLE_MAX"
          autocomplete="off"
          :readonly="!editable"
          :class="fieldClass"
          @change="saveTitle"
        />
      </div>
      <div class="space-y-1">
        <label for="detalhe-prazo" class="text-sm font-medium">Prazo</label>
        <input
          id="detalhe-prazo"
          :key="attempt"
          type="date"
          :value="task.dueDate ?? ''"
          :readonly="!editable"
          :class="fieldClass"
          @change="saveDue"
        />
      </div>
      <TaskFields
        :key="`campos-${attempt}`"
        id-prefix="detalhe"
        :values="task"
        :disabled="!editable"
        @change="saveField"
      />
      <TaskDescription
        :key="task.id"
        v-model:dirty="descriptionDirty"
        :task="task"
        :can-edit="editable"
        :busy="saving"
        @save="update({ description: $event }, 'Descrição salva.')"
      />
      <TaskCardDetails
        :key="`detalhes-${task.id}`"
        v-model:dirty="detailsDirty"
        :class="subsectionClass"
        :task="task"
        :known-labels="knownLabels"
        :can-edit="editable"
        :busy="saving"
        :save="cardSaver(task.id)"
      />
      <details :class="subsectionClass" class="text-sm">
        <summary class="cursor-pointer py-1 font-medium">
          Dependências ({{ task.blockedBy.length }})
        </summary>
        <fieldset :key="attempt" class="mt-2 space-y-1" :disabled="!editable">
          <legend class="text-xs text-muted-foreground">Tarefas que vêm antes desta</legend>
          <p v-if="others.length === 0" class="text-muted-foreground">
            Não há outras tarefas ativas.
          </p>
          <label v-for="other in others" :key="other.id" class="flex items-center gap-2 py-1">
            <input
              type="checkbox"
              class="size-4 shrink-0 accent-primary"
              :checked="task.blockedBy.includes(other.id)"
              @change="toggleDependency(other.id, ($event.target as HTMLInputElement).checked)"
            />
            <span class="min-w-0 truncate">{{ other.title }}</span>
          </label>
        </fieldset>
      </details>
      <RecordLinks
        :key="`vinculos-${task.id}`"
        :class="subsectionClass"
        :record="{ kind: 'tasks', id: task.id }"
        :title="task.title"
        :can-edit="editable"
      />
      <HistoryPanel
        :key="`historico-${task.id}`"
        :class="subsectionClass"
        :title="task.title"
        :load="() => work.loadTaskHistory(task!)"
        :describe="describeVersion"
        :restore="restore"
        :disabled="!editable || saving"
      />
    </div>
  </FormSheet>
</template>
