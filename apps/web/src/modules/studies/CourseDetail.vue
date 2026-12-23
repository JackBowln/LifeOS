<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef } from 'vue'
import {
  ENTRY_KINDS_OF,
  STUDY_ENTRY_STATUSES,
  STUDY_LESSONS_MAX,
  STUDY_RESULT_MAX,
  STUDY_TITLE_MAX,
  type StudyCourse,
  type StudyEntry,
  type StudyEntryKind,
  type StudyEntryStatus,
} from '@lifeos/contracts'
import { useStudiesStore } from '@/core/studies/studies.store'
import {
  ENTRY_KIND_LABEL,
  dateText,
  drivingStatus,
  entriesOf,
  entryName,
  entryStatusLabel,
  isGraded,
  lessonsText,
} from '@/core/studies/studies.logic'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, ruledListClass } from '@/shared/ui/section.variants'
import { useFormLock } from '@/shared/lib/useFormLock'

/** Etapas de um curso. Na carta de condução, também as aulas em relação à meta e os exames. */
const props = defineProps<{ course: StudyCourse; progressClass: string }>()
const store = useStudiesStore()
const uid = useId()
const { locked, whileLocked } = useFormLock()

const kinds = computed(() => ENTRY_KINDS_OF[props.course.kind])
const entries = computed(() => entriesOf(store.entries, props.course.id))
const driving = computed(() =>
  props.course.kind === 'conducao' ? drivingStatus(props.course, entries.value) : null,
)

const editing = ref<StudyEntry | null>(null)
const removed = ref<StudyEntry | null>(null)
const kind = ref<StudyEntryKind>(kinds.value[0]!)
const title = ref('')
const date = ref('')
const status = ref<StudyEntryStatus>('pendente')
const lessons = ref<number | string>(1)
const result = ref('')
const message = ref<string | null>(null)
const problem = ref<string | null>(null)
const kindInput = useTemplateRef<HTMLSelectElement>('kindInput')

const countsLessons = computed(() => kind.value === 'teorica' || kind.value === 'pratica')
const statusOptions = computed(() =>
  STUDY_ENTRY_STATUSES.filter((option) => option !== 'reprovada' || isGraded(kind.value)),
)

function finish(ok: boolean, done: string): void {
  message.value = ok ? done : null
  problem.value = ok ? null : store.actionError
  removed.value = null
}

/** Mantém o tipo escolhido: lançar várias aulas seguidas é o caso comum. */
function reset(): void {
  editing.value = null
  title.value = ''
  date.value = ''
  status.value = 'pendente'
  lessons.value = 1
  result.value = ''
}

function fixStatus(): void {
  if (!statusOptions.value.includes(status.value)) status.value = 'pendente'
}

async function save(): Promise<void> {
  // A etapa pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = store.entries.find((entry) => entry.id === editing.value?.id) ?? null
  const ok = await store.saveEntry(current, {
    courseId: props.course.id,
    kind: kind.value,
    title: title.value,
    date: date.value || null,
    status: status.value,
    lessons: countsLessons.value ? Number(lessons.value) : 1,
    result: isGraded(kind.value) ? result.value : '',
  })
  finish(ok, current ? 'Etapa salva.' : 'Etapa adicionada.')
  if (ok) reset()
}

async function edit(entry: StudyEntry): Promise<void> {
  editing.value = entry
  kind.value = entry.kind
  title.value = entry.title
  date.value = entry.date ?? ''
  status.value = entry.status
  lessons.value = entry.lessons
  result.value = entry.result
  message.value = null
  problem.value = null
  await nextTick()
  kindInput.value?.focus()
}

async function setStatus(entry: StudyEntry, next: StudyEntryStatus): Promise<void> {
  const ok = await store.setEntryStatus(entry, next)
  finish(ok, `${entryName(entry)}: ${entryStatusLabel(entry.kind, next).toLowerCase()}.`)
}

async function remove(entry: StudyEntry): Promise<void> {
  const ok = await store.setState('studyEntries', entry, 'deleted')
  finish(ok, `${entryName(entry)}: excluída.`)
  if (!ok) return
  removed.value = entry
  if (editing.value?.id === entry.id) reset()
}

async function restore(): Promise<void> {
  const current = store.entries.find((entry) => entry.id === removed.value?.id)
  if (!current) return
  const ok = await store.setState('studyEntries', current, 'active')
  finish(ok, `${entryName(current)}: de volta à lista.`)
}
</script>

<template>
  <div class="space-y-4">
    <p v-if="course.notes" class="whitespace-pre-wrap break-words text-sm">{{ course.notes }}</p>

    <dl
      v-if="driving"
      :aria-label="`Acompanhamento de ${course.title}`"
      class="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2"
    >
      <div
        v-for="row in [
          { label: 'Aulas teóricas', value: driving.theory },
          { label: 'Aulas práticas', value: driving.practice },
        ]"
        :key="row.label"
        class="space-y-1"
      >
        <dt class="text-muted-foreground">{{ row.label }}</dt>
        <dd class="space-y-1 font-medium">
          {{ lessonsText(row.value) }}
          <progress
            v-if="row.value.total > 0"
            :class="progressClass"
            :value="row.value.percent"
            max="100"
            :aria-label="`${row.label} de ${course.title}`"
          />
        </dd>
      </div>
      <div class="space-y-1">
        <dt class="text-muted-foreground">Exame teórico</dt>
        <dd class="font-medium">{{ driving.theoryExam }}</dd>
      </div>
      <div class="space-y-1">
        <dt class="text-muted-foreground">Exame prático</dt>
        <dd class="font-medium">{{ driving.practiceExam }}</dd>
      </div>
    </dl>

    <form :aria-label="`Etapa de ${course.title}`" novalidate @submit.prevent="whileLocked(save)">
      <fieldset :disabled="locked" class="grid min-w-0 gap-3 sm:grid-cols-2">
        <div class="space-y-1">
          <label :for="`${uid}-tipo`" class="text-sm font-medium">Tipo de etapa</label>
          <select
            :id="`${uid}-tipo`"
            ref="kindInput"
            v-model="kind"
            :class="fieldClass"
            @change="fixStatus"
          >
            <option v-for="option in kinds" :key="option" :value="option">
              {{ ENTRY_KIND_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label :for="`${uid}-nome`" class="text-sm font-medium">
            {{
              course.kind === 'conducao' && kind !== 'prazo' ? 'Descrição (opcional)' : 'O que é'
            }}
          </label>
          <input
            :id="`${uid}-nome`"
            v-model="title"
            type="text"
            :maxlength="STUDY_TITLE_MAX"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label :for="`${uid}-data`" class="text-sm font-medium">
            {{ kind === 'prazo' ? 'Data' : 'Data (opcional)' }}
          </label>
          <input :id="`${uid}-data`" v-model="date" type="date" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label :for="`${uid}-situacao`" class="text-sm font-medium">Situação</label>
          <select :id="`${uid}-situacao`" v-model="status" :class="fieldClass">
            <option v-for="option in statusOptions" :key="option" :value="option">
              {{ entryStatusLabel(kind, option) }}
            </option>
          </select>
        </div>
        <div v-if="countsLessons" class="space-y-1">
          <label :for="`${uid}-aulas`" class="text-sm font-medium">Quantidade de aulas</label>
          <input
            :id="`${uid}-aulas`"
            v-model="lessons"
            type="number"
            min="1"
            :max="STUDY_LESSONS_MAX"
            step="1"
            :class="fieldClass"
          />
        </div>
        <div v-if="isGraded(kind)" class="space-y-1">
          <label :for="`${uid}-nota`" class="text-sm font-medium"
            >Nota ou resultado (opcional)</label
          >
          <input
            :id="`${uid}-nota`"
            v-model="result"
            type="text"
            :maxlength="STUDY_RESULT_MAX"
            placeholder="Ex.: 16 em 20"
            :class="fieldClass"
          />
        </div>
        <div class="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" size="sm" :busy="store.isBusy" :disabled="!store.ready">
            {{ editing ? 'Salvar etapa' : 'Adicionar etapa' }}
          </Button>
          <Button v-if="editing" variant="ghost" size="sm" @click="reset">Desistir</Button>
        </div>
      </fieldset>
    </form>
    <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
    <div v-if="message" class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <p role="status">{{ message }}</p>
      <Button v-if="removed" variant="outline" size="sm" :disabled="store.isBusy" @click="restore">
        Desfazer
      </Button>
    </div>

    <p v-if="entries.length === 0" :class="emptyClass">Nenhuma etapa ainda.</p>
    <ul v-else :aria-label="`Etapas de ${course.title}`" :class="ruledListClass" class="text-sm">
      <li
        v-for="entry in entries"
        :key="entry.id"
        class="flex flex-wrap items-center justify-between gap-2 py-2"
      >
        <div class="min-w-0 break-words">
          <span class="font-medium">{{ entryName(entry) }}</span>
          <span class="block text-xs text-muted-foreground">
            <template v-if="entry.title">{{ ENTRY_KIND_LABEL[entry.kind] }} · </template
            >{{ entryStatusLabel(entry.kind, entry.status)
            }}<template v-if="entry.date"> · {{ dateText(entry.date) }}</template
            ><template v-if="entry.lessons > 1"> · {{ entry.lessons }} aulas</template
            ><template v-if="entry.result"> · {{ entry.result }}</template>
          </span>
        </div>
        <div class="flex flex-wrap gap-2">
          <template v-if="entry.status === 'pendente'">
            <Button
              variant="outline"
              size="sm"
              :aria-label="`${entryStatusLabel(entry.kind, 'concluida')}: ${entryName(entry)}`"
              :disabled="store.isBusy"
              @click="setStatus(entry, 'concluida')"
            >
              {{ entryStatusLabel(entry.kind, 'concluida') }}
            </Button>
            <Button
              v-if="isGraded(entry.kind)"
              variant="ghost"
              size="sm"
              :aria-label="`${entryStatusLabel(entry.kind, 'reprovada')}: ${entryName(entry)}`"
              :disabled="store.isBusy"
              @click="setStatus(entry, 'reprovada')"
            >
              {{ entryStatusLabel(entry.kind, 'reprovada') }}
            </Button>
          </template>
          <Button
            v-else
            variant="ghost"
            size="sm"
            :aria-label="`Reabrir: ${entryName(entry)}`"
            :disabled="store.isBusy"
            @click="setStatus(entry, 'pendente')"
          >
            Reabrir
          </Button>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Editar: ${entryName(entry)}`"
            :disabled="store.isBusy"
            @click="edit(entry)"
          >
            Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Excluir: ${entryName(entry)}`"
            :disabled="store.isBusy"
            @click="remove(entry)"
          >
            Excluir
          </Button>
        </div>
      </li>
    </ul>
  </div>
</template>
