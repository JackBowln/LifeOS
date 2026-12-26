<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import {
  STUDY_COURSE_KINDS,
  STUDY_LESSON_GOAL_MAX,
  STUDY_NOTES_MAX,
  STUDY_TITLE_MAX,
  type StudyCourse,
  type StudyCourseKind,
} from '@lifeos/contracts'
import { COURSE_KIND_LABEL } from '@/core/studies/studies.logic'
import { useStudiesStore } from '@/core/studies/studies.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

/** Cria ou edita um curso (LIFE-103). As etapas têm a própria folha, no detalhe. */
const store = useStudiesStore()
const toast = useToastStore()

const editing = shallowRef<StudyCourse | null>(null)
const kind = ref<StudyCourseKind>('curso')
const title = ref('')
const institution = ref('')
const dueDate = ref('')
const theoryGoal = ref<number | string>('')
const practiceGoal = ref<number | string>('')
const notes = ref('')
const error = ref<string | null>(null)

/** v-model em input type="number" entrega número ou texto vazio; vazio vira "sem meta". */
function optionalNumber(value: number | string): number | null {
  return value === '' ? null : Number(value)
}

function draft() {
  const isDriving = kind.value === 'conducao'
  return {
    kind: kind.value,
    title: title.value,
    institution: institution.value,
    dueDate: dueDate.value || null,
    theoryGoal: isDriving ? optionalNumber(theoryGoal.value) : null,
    practiceGoal: isDriving ? optionalNumber(practiceGoal.value) : null,
    notes: notes.value,
  }
}
const { open: isOpen, dirty, dismiss, show, offline } = useDraftSheet(draft)

function open(course: StudyCourse | null = null): void {
  if (isOpen.value) return
  editing.value = course
  kind.value = course?.kind ?? 'curso'
  title.value = course?.title ?? ''
  institution.value = course?.institution ?? ''
  dueDate.value = course?.dueDate ?? ''
  theoryGoal.value = course?.theoryGoal ?? ''
  practiceGoal.value = course?.practiceGoal ?? ''
  notes.value = course?.notes ?? ''
  error.value = null
  show()
}

async function submit(): Promise<void> {
  error.value = null
  // O registro pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = store.courses.find(({ id }) => id === editing.value?.id) ?? editing.value
  if (!(await store.saveCourse(current, draft()))) {
    error.value = store.actionError
    return
  }
  isOpen.value = false
  toast.show({ text: current ? 'Curso salvo.' : 'Curso criado.' })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar curso' : 'Novo curso'"
    :submit-label="editing ? 'Salvar curso' : 'Criar curso'"
    :dirty="dirty"
    :busy="store.isBusy"
    :disabled="!store.ready"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="estudos-tipo" class="text-sm font-medium">Tipo</label>
        <select id="estudos-tipo" v-model="kind" :class="fieldClass" :disabled="editing !== null">
          <option v-for="option in STUDY_COURSE_KINDS" :key="option" :value="option">
            {{ COURSE_KIND_LABEL[option] }}
          </option>
        </select>
        <p v-if="editing" class="text-xs text-muted-foreground">
          O tipo não muda depois de criado: as etapas dependem dele.
        </p>
      </div>
      <div class="space-y-1">
        <label for="estudos-nome" class="text-sm font-medium">Nome</label>
        <input
          id="estudos-nome"
          v-model="title"
          type="text"
          :maxlength="STUDY_TITLE_MAX"
          placeholder="Ex.: Estatística, Carta B"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="estudos-instituicao" class="text-sm font-medium">
          {{ kind === 'conducao' ? 'Escola de condução (opcional)' : 'Instituição (opcional)' }}
        </label>
        <input
          id="estudos-instituicao"
          v-model="institution"
          type="text"
          :maxlength="STUDY_TITLE_MAX"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="estudos-prazo" class="text-sm font-medium">Prazo final (opcional)</label>
        <input id="estudos-prazo" v-model="dueDate" type="date" :class="fieldClass" />
      </div>
      <template v-if="kind === 'conducao'">
        <div class="space-y-1">
          <label for="estudos-teoricas" class="text-sm font-medium"
            >Meta de aulas teóricas (opcional)</label
          >
          <input
            id="estudos-teoricas"
            v-model="theoryGoal"
            type="number"
            min="1"
            :max="STUDY_LESSON_GOAL_MAX"
            step="1"
            aria-describedby="estudos-metas-ajuda"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label for="estudos-praticas" class="text-sm font-medium"
            >Meta de aulas práticas (opcional)</label
          >
          <input
            id="estudos-praticas"
            v-model="practiceGoal"
            type="number"
            min="1"
            :max="STUDY_LESSON_GOAL_MAX"
            step="1"
            aria-describedby="estudos-metas-ajuda"
            :class="fieldClass"
          />
        </div>
        <p id="estudos-metas-ajuda" class="text-xs text-muted-foreground sm:col-span-2">
          Confirme com a sua escola quantas aulas são exigidas: o LifeOS não consulta essa regra.
        </p>
      </template>
      <div class="space-y-1 sm:col-span-2">
        <label for="estudos-notas" class="text-sm font-medium">Notas (opcional)</label>
        <textarea
          id="estudos-notas"
          v-model="notes"
          :maxlength="STUDY_NOTES_MAX"
          :class="areaClass"
        />
      </div>
    </div>
  </FormSheet>
</template>
