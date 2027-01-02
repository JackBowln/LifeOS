<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import {
  TASK_CHECKLIST_MAX,
  TASK_LABELS_MAX,
  TASK_LABEL_COLORS,
  TASK_LABEL_NAME_MAX,
  TITLE_MAX,
  acceptedContentTypes,
  type Task,
  type TaskCard,
  type TaskLabel,
  type TaskLabelColor,
} from '@lifeos/contracts'
import { Plus, X } from 'lucide-vue-next'
import { useAttachmentsStore } from '@/core/attachments/attachments.store'
import Button from '@/shared/ui/Button.vue'
import CommitInput from '@/shared/ui/CommitInput.vue'
import { compactFieldClass } from '@/shared/ui/field.variants'
import { LABEL_COLOR_NAME, LABEL_TONE } from './task-labels'

/**
 * Edição da capa, das etiquetas e do progresso, na folha da tarefa (ADR-093, ADR-135). Cada mudança grava sozinha.
 * `save` é função, e não evento: o envio da capa pode terminar depois que o cartão mudou de coluna.
 */
const props = defineProps<{
  task: Task
  /** Etiquetas já usadas no espaço, para sugerir o nome e repetir a cor. */
  knownLabels: TaskLabel[]
  canEdit: boolean
  busy: boolean
  save: (changes: Partial<TaskCard>, success: string) => Promise<boolean>
}>()
/** Há etiqueta ou passo digitado e ainda não adicionado. */
const dirty = defineModel<boolean>('dirty')

const id = useId()
const uploads = useAttachmentsStore()
const disabled = computed(() => !props.canEdit || props.busy)

// ---------- Capa ----------
const picker = ref<HTMLInputElement | null>(null)
const coverError = ref<string | null>(null)
const uploadKey = computed(() => `capa-${props.task.id}`)
const upload = computed(() => uploads.uploads.find((entry) => entry.fieldKey === uploadKey.value))

async function pickCover(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  coverError.value = null
  if (!file) return
  uploads.discardPending(uploadKey.value)
  const { save } = props
  const old = props.task.cover
  coverError.value = await uploads.add({
    workspaceId: props.task.workspaceId,
    fieldKey: uploadKey.value,
    kind: 'image',
    file,
    count: 0,
    onDone: async (cover) => {
      // Só o arquivo que ficou sem uso é apagado: o antigo se gravou, o novo se não gravou.
      const saved = await save({ cover }, 'Capa salva.')
      const unused = saved ? old : cover
      if (unused) await uploads.discardFile(unused)
    },
  })
}

async function removeCover(): Promise<void> {
  const old = props.task.cover
  if ((await props.save({ cover: null }, 'Capa removida.')) && old) await uploads.discardFile(old)
}

// ---------- Etiquetas ----------
const labelName = ref('')
const labelColor = ref<TaskLabelColor>('teal')

/** Nome já usado no espaço traz a cor dele. */
function matchKnown(): void {
  const name = labelName.value.trim().toLocaleLowerCase('pt-BR')
  const known = props.knownLabels.find((label) => label.name.toLocaleLowerCase('pt-BR') === name)
  if (known) labelColor.value = known.color
}

async function addLabel(): Promise<void> {
  const labels = [...props.task.labels, { name: labelName.value, color: labelColor.value }]
  if (await props.save({ labels }, 'Etiqueta adicionada.')) labelName.value = ''
}

function removeLabel(name: string): Promise<boolean> {
  return props.save(
    { labels: props.task.labels.filter((label) => label.name !== name) },
    'Etiqueta removida.',
  )
}

// ---------- Progresso ----------
const stepText = ref('')

async function addStep(): Promise<void> {
  const step = { id: crypto.randomUUID(), text: stepText.value, done: false }
  if (await props.save({ checklist: [...props.task.checklist, step] }, 'Passo adicionado.'))
    stepText.value = ''
}

function toggleStep(stepId: string, done: boolean): Promise<boolean> {
  return props.save(
    {
      checklist: props.task.checklist.map((step) =>
        step.id === stepId ? { ...step, done } : step,
      ),
    },
    'Progresso atualizado.',
  )
}

function removeStep(stepId: string): Promise<boolean> {
  return props.save(
    { checklist: props.task.checklist.filter((step) => step.id !== stepId) },
    'Passo removido.',
  )
}

watch(
  [labelName, stepText],
  ([label, step]) => (dirty.value = Boolean(label.trim() || step.trim())),
)

function setPercent(value: string): Promise<boolean> {
  return props.save({ progress: value === '' ? null : Number(value) }, 'Progresso atualizado.')
}
</script>

<template>
  <div class="space-y-4 text-sm">
    <section :aria-labelledby="`${id}-aparencia`">
      <h3 :id="`${id}-aparencia`" class="font-medium">Capa e etiquetas</h3>
      <div class="mt-2 space-y-3">
        <div role="group" :aria-label="`Capa de ${task.title}`" class="space-y-1">
          <p v-if="!task.cover && !upload" class="text-muted-foreground">Sem capa.</p>
          <div v-if="upload" class="space-y-1">
            <progress
              v-if="upload.status === 'uploading'"
              class="w-full accent-primary"
              :value="upload.progress ?? undefined"
              max="100"
              :aria-label="`${upload.progress === null ? 'Preparando' : 'Enviando'} ${upload.name}`"
            />
            <p v-else role="alert" class="text-destructive">{{ upload.message }}</p>
            <p v-if="upload.progress === null" class="text-xs text-muted-foreground">Preparando…</p>
            <Button
              v-if="upload.status !== 'uploading'"
              variant="outline"
              size="sm"
              @click="uploads.retry(upload.id)"
              >Tentar de novo</Button
            >
            <Button variant="ghost" size="sm" @click="uploads.discardPending(uploadKey)">{{
              upload.status === 'uploading' ? 'Cancelar envio' : 'Descartar'
            }}</Button>
          </div>
          <div v-if="canEdit" class="flex flex-wrap gap-1.5">
            <input
              ref="picker"
              type="file"
              class="sr-only"
              tabindex="-1"
              :accept="acceptedContentTypes('image').join(',')"
              :aria-label="`Escolher capa de ${task.title}`"
              @change="pickCover"
            />
            <Button
              variant="outline"
              size="sm"
              :disabled="disabled || upload?.status === 'uploading'"
              @click="picker?.click()"
              >{{ task.cover ? 'Trocar capa' : 'Escolher capa' }}</Button
            >
            <Button
              v-if="task.cover"
              variant="ghost"
              size="sm"
              :disabled="disabled"
              @click="removeCover"
              >Remover capa</Button
            >
          </div>
          <p v-if="coverError" role="alert" class="text-destructive">{{ coverError }}</p>
        </div>

        <ul v-if="task.labels.length" class="space-y-1" :aria-label="`Etiquetas de ${task.title}`">
          <li
            v-for="label in task.labels"
            :key="label.name"
            class="flex items-center justify-between gap-2"
          >
            <span class="min-w-0 break-words font-medium" :class="LABEL_TONE[label.color]">{{
              label.name
            }}</span>
            <Button
              v-if="canEdit"
              variant="ghost"
              size="icon-sm"
              :aria-label="`Remover etiqueta ${label.name}`"
              :disabled="disabled"
              @click="removeLabel(label.name)"
              ><X class="size-4" aria-hidden="true"
            /></Button>
          </li>
        </ul>
        <form
          v-if="canEdit && task.labels.length < TASK_LABELS_MAX"
          class="flex flex-wrap gap-1.5"
          novalidate
          @submit.prevent="addLabel"
        >
          <label class="sr-only" :for="`${id}-etiqueta`">Nova etiqueta de "{{ task.title }}"</label>
          <input
            :id="`${id}-etiqueta`"
            v-model="labelName"
            :list="`${id}-etiquetas`"
            :maxlength="TASK_LABEL_NAME_MAX"
            placeholder="Etiqueta"
            autocomplete="off"
            :class="compactFieldClass"
            class="min-w-0 flex-1 basis-24"
            @input="matchKnown"
          />
          <datalist :id="`${id}-etiquetas`">
            <option v-for="label in knownLabels" :key="label.name" :value="label.name" />
          </datalist>
          <label class="sr-only" :for="`${id}-cor`">Cor da nova etiqueta</label>
          <select
            :id="`${id}-cor`"
            v-model="labelColor"
            :class="[compactFieldClass, LABEL_TONE[labelColor]]"
          >
            <option
              v-for="color in TASK_LABEL_COLORS"
              :key="color"
              :value="color"
              class="text-foreground"
            >
              {{ LABEL_COLOR_NAME[color] }}
            </option>
          </select>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            aria-label="Adicionar etiqueta"
            :disabled="disabled"
          >
            <Plus class="size-4" aria-hidden="true" />Adicionar
          </Button>
        </form>
      </div>
    </section>

    <section :aria-labelledby="`${id}-progresso`">
      <h3 :id="`${id}-progresso`" class="font-medium">Progresso</h3>
      <div class="mt-2 space-y-2">
        <ul v-if="task.checklist.length" :aria-label="`Checklist de ${task.title}`">
          <li v-for="step in task.checklist" :key="step.id" class="flex items-start gap-1">
            <label class="flex min-w-0 flex-1 items-start gap-2 py-1">
              <input
                type="checkbox"
                class="mt-px size-4 shrink-0 accent-primary"
                :checked="step.done"
                :disabled="disabled"
                @change="toggleStep(step.id, ($event.target as HTMLInputElement).checked)"
              />
              <span
                class="min-w-0 break-words"
                :class="step.done ? 'text-muted-foreground line-through' : ''"
                >{{ step.text }}</span
              >
            </label>
            <Button
              v-if="canEdit"
              variant="ghost"
              size="icon-sm"
              :aria-label="`Remover passo ${step.text}`"
              :disabled="disabled"
              @click="removeStep(step.id)"
              ><X class="size-4" aria-hidden="true"
            /></Button>
          </li>
        </ul>
        <form
          v-if="canEdit && task.checklist.length < TASK_CHECKLIST_MAX"
          class="flex flex-wrap gap-1.5"
          novalidate
          @submit.prevent="addStep"
        >
          <label class="sr-only" :for="`${id}-passo`">Novo passo de "{{ task.title }}"</label>
          <input
            :id="`${id}-passo`"
            v-model="stepText"
            :maxlength="TITLE_MAX"
            placeholder="Novo passo"
            autocomplete="off"
            :class="compactFieldClass"
            class="min-w-0 flex-1 basis-24"
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            aria-label="Adicionar passo"
            :disabled="disabled"
          >
            <Plus class="size-4" aria-hidden="true" />Adicionar
          </Button>
        </form>
        <div v-if="task.checklist.length === 0" class="flex flex-wrap items-center gap-2">
          <label :for="`${id}-porcentagem`">Ou porcentagem</label>
          <CommitInput
            :id="`${id}-porcentagem`"
            type="number"
            min="0"
            max="100"
            step="1"
            inputmode="numeric"
            :value="task.progress ?? ''"
            :class="compactFieldClass"
            class="w-20"
            :disabled="disabled"
            :commit="setPercent"
          />
        </div>
      </div>
    </section>
  </div>
</template>
