<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import {
  STUDY_COURSE_KINDS,
  STUDY_LESSON_GOAL_MAX,
  STUDY_NOTES_MAX,
  STUDY_TITLE_MAX,
  type StudyCourse,
  type StudyCourseKind,
} from '@lifeos/contracts'
import { useStudiesStore } from '@/core/studies/studies.store'
import { useStudiesData } from '@/core/studies/useStudiesData'
import {
  COURSE_KIND_LABEL,
  courseProgress,
  dateText,
  daysText,
  drivingStatus,
  entriesOf,
  lessonsText,
  openDeadlines,
} from '@/core/studies/studies.logic'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import { useToastStore } from '@/core/ui/toast.store'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import CourseDetail from './CourseDetail.vue'
import { useFormLock } from '@/shared/lib/useFormLock'

/** Estudos (ADR-119): cursos, faculdade e carta de condução. O progresso vem das etapas. */
useStudiesData()
const store = useStudiesStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const today = computed(() => todayIn(preferences.prefs.timeZone || env.defaultTimeZone))

const progressClass =
  'h-2 w-full appearance-none overflow-hidden rounded-full border-0 bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary'

const VIEW_LABEL = { active: 'Em andamento', archived: 'Arquivados', deleted: 'Lixeira' } as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('active')
const openId = ref<string | null>(null)

const DEADLINES_SHOWN = 8
const deadlines = computed(() => openDeadlines(store.courses, store.entries, today.value))
const visible = computed(() =>
  byUpdatedDesc(store.courses.filter((course) => course.state === view.value)),
)

function progressText(course: StudyCourse): string {
  const entries = entriesOf(store.entries, course.id)
  if (course.kind === 'conducao') {
    const status = drivingStatus(course, entries)
    return `Teóricas: ${lessonsText(status.theory)} · Práticas: ${lessonsText(status.practice)}`
  }
  const { done, total, percent } = courseProgress(entries)
  return total === 0 ? 'Sem etapas' : `${done} de ${total} etapas (${percent}%)`
}

// Formulário de curso
const { locked, whileLocked } = useFormLock()
const editing = ref<StudyCourse | null>(null)
const kind = ref<StudyCourseKind>('curso')
const title = ref('')
const institution = ref('')
const dueDate = ref('')
const theoryGoal = ref<number | string>('')
const practiceGoal = ref<number | string>('')
const notes = ref('')
const titleInput = useTemplateRef<HTMLInputElement>('titleInput')

/** Cada mensagem aparece junto de onde a ação aconteceu. */
const notice = ref<{ place: 'form' | 'list'; text: string; failed: boolean } | null>(null)
function finish(place: 'form' | 'list', ok: boolean, done: string): void {
  notice.value = { place, text: ok ? done : (store.actionError ?? ''), failed: !ok }
}

/** v-model em input type="number" entrega número ou texto vazio; vazio vira "sem meta". */
function optionalNumber(value: number | string): number | null {
  return value === '' ? null : Number(value)
}

function reset(): void {
  editing.value = null
  kind.value = 'curso'
  title.value = ''
  institution.value = ''
  dueDate.value = ''
  theoryGoal.value = ''
  practiceGoal.value = ''
  notes.value = ''
}

async function edit(course: StudyCourse): Promise<void> {
  editing.value = course
  kind.value = course.kind
  title.value = course.title
  institution.value = course.institution
  dueDate.value = course.dueDate ?? ''
  theoryGoal.value = course.theoryGoal ?? ''
  practiceGoal.value = course.practiceGoal ?? ''
  notes.value = course.notes
  notice.value = null
  await nextTick()
  titleInput.value?.focus()
}

async function save(): Promise<void> {
  const current = store.courses.find((course) => course.id === editing.value?.id) ?? null
  const isDriving = kind.value === 'conducao'
  const ok = await store.saveCourse(current, {
    kind: kind.value,
    title: title.value,
    institution: institution.value,
    dueDate: dueDate.value || null,
    theoryGoal: isDriving ? optionalNumber(theoryGoal.value) : null,
    practiceGoal: isDriving ? optionalNumber(practiceGoal.value) : null,
    notes: notes.value,
  })
  finish('form', ok, current ? 'Curso salvo.' : 'Curso criado.')
  if (ok) reset()
}

async function setState(course: StudyCourse, state: View): Promise<void> {
  notice.value = null
  let ok: boolean
  if (state === 'deleted') {
    ok = await toast.removeWithUndo(course, {
      store,
      list: () => store.courses,
      remove: () => store.setState('studyCourses', course, 'deleted'),
      restore: (latest) => store.setState('studyCourses', latest, course.state),
      removed: `${course.title}: enviado para a lixeira.`,
      restored: `${course.title}: restaurado.`,
    })
  } else {
    ok = await store.setState('studyCourses', course, state)
    const done = { active: 'de volta aos cursos em andamento', archived: 'arquivado' }
    finish('list', ok, `${course.title}: ${done[state]}.`)
  }
  if (ok && editing.value?.id === course.id) reset()
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Estudos"
      description="Cursos, faculdade e carta de condução, com prazos e progresso. Tudo fica privado na sua conta."
    />
    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="estudos-prazos" :class="sectionClass" class="space-y-3">
      <h2 id="estudos-prazos" :class="sectionTitleClass">Próximos prazos</h2>
      <p v-if="deadlines.length === 0" :class="emptyClass">
        Nenhum prazo em aberto. Etapas pendentes com data e o prazo final dos cursos aparecem aqui.
      </p>
      <ul v-else :class="ruledListClass" class="text-sm">
        <li
          v-for="deadline in deadlines.slice(0, DEADLINES_SHOWN)"
          :key="deadline.key"
          class="flex flex-wrap items-center justify-between gap-2 py-2"
        >
          <div class="min-w-0 break-words">
            <span class="font-medium">{{ deadline.label }}</span>
            <span class="block text-xs text-muted-foreground">{{ deadline.course.title }}</span>
          </div>
          <span :class="deadline.days < 0 ? 'font-medium text-destructive' : ''">
            {{ dateText(deadline.date) }}, {{ daysText(deadline.days) }}
          </span>
        </li>
      </ul>
      <p v-if="deadlines.length > DEADLINES_SHOWN" class="text-xs text-muted-foreground">
        Mais {{ deadlines.length - DEADLINES_SHOWN }} nos cursos abaixo.
      </p>
    </section>

    <section aria-labelledby="estudos-cursos" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="estudos-cursos" :class="sectionTitleClass">
          {{ VIEW_LABEL[view] }} ({{ visible.length }})
        </h2>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Mostrar">
          <Button
            v-for="option in Object.keys(VIEW_LABEL) as View[]"
            :key="option"
            :variant="view === option ? 'default' : 'ghost'"
            size="sm"
            :aria-pressed="view === option"
            @click="view = option"
          >
            {{ VIEW_LABEL[option] }}
          </Button>
        </div>
      </div>
      <p
        v-if="notice?.place === 'list'"
        :role="notice.failed ? 'alert' : 'status'"
        class="text-sm"
        :class="notice.failed ? 'text-destructive' : 'text-muted-foreground'"
      >
        {{ notice.text }}
      </p>
      <p v-if="visible.length === 0" :class="emptyClass">
        {{ view === 'active' ? 'Nenhum curso. Crie o primeiro no formulário.' : 'Nada por aqui.' }}
      </p>
      <ul v-else aria-label="Cursos" :class="ruledListClass">
        <li v-for="course in visible" :key="course.id" class="space-y-3 py-4">
          <div class="space-y-1">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="min-w-0 break-words font-medium">{{ course.title }}</h3>
              <span class="text-xs text-muted-foreground">
                {{ COURSE_KIND_LABEL[course.kind]
                }}<template v-if="course.institution"> · {{ course.institution }}</template>
              </span>
            </div>
            <p class="text-sm text-muted-foreground">
              {{ progressText(course)
              }}<template v-if="course.dueDate"> · até {{ dateText(course.dueDate) }}</template>
            </p>
            <progress
              v-if="
                course.kind !== 'conducao' &&
                courseProgress(entriesOf(store.entries, course.id)).total > 0
              "
              :class="progressClass"
              :value="courseProgress(entriesOf(store.entries, course.id)).percent"
              max="100"
              :aria-label="`Progresso de ${course.title}`"
            />
          </div>
          <div class="flex flex-wrap gap-2">
            <template v-if="view !== 'deleted'">
              <Button
                variant="outline"
                size="sm"
                :aria-expanded="openId === course.id"
                :aria-label="`Etapas do curso ${course.title}`"
                @click="openId = openId === course.id ? null : course.id"
              >
                {{ openId === course.id ? 'Fechar etapas' : 'Etapas' }}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Editar curso ${course.title}`"
                :disabled="store.isBusy"
                @click="edit(course)"
              >
                Editar
              </Button>
            </template>
            <Button
              v-if="view === 'active'"
              variant="ghost"
              size="sm"
              :aria-label="`Arquivar curso ${course.title}`"
              :disabled="store.isBusy"
              @click="setState(course, 'archived')"
            >
              Arquivar
            </Button>
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`${view === 'archived' ? 'Reativar' : 'Restaurar'} curso ${course.title}`"
              :disabled="store.isBusy"
              @click="setState(course, 'active')"
            >
              {{ view === 'archived' ? 'Reativar' : 'Restaurar' }}
            </Button>
            <Button
              v-if="view !== 'deleted'"
              variant="ghost"
              size="sm"
              :aria-label="`Enviar curso para a lixeira: ${course.title}`"
              :disabled="store.isBusy"
              @click="setState(course, 'deleted')"
            >
              Lixeira
            </Button>
          </div>
          <CourseDetail
            v-if="openId === course.id && view !== 'deleted'"
            :course="course"
            :progress-class="progressClass"
          />
        </li>
      </ul>
    </section>

    <section aria-labelledby="estudos-editor" :class="sectionClass" class="space-y-4">
      <h2 id="estudos-editor" :class="sectionTitleClass">
        {{ editing ? 'Editar curso' : 'Novo curso' }}
      </h2>
      <form novalidate @submit.prevent="whileLocked(save)">
        <fieldset :disabled="locked" class="grid min-w-0 gap-3 sm:grid-cols-2">
          <div class="space-y-1">
            <label for="estudos-tipo" class="text-sm font-medium">Tipo</label>
            <select
              id="estudos-tipo"
              v-model="kind"
              :class="fieldClass"
              :disabled="editing !== null"
            >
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
              ref="titleInput"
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
              Confirme com a sua escola quantas aulas são exigidas: o LifeOS não consulta essa
              regra.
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
          <div class="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" :busy="store.isBusy" :disabled="!store.ready">
              {{ editing ? 'Salvar curso' : 'Criar curso' }}
            </Button>
            <Button v-if="editing" variant="ghost" @click="reset">Desistir</Button>
          </div>
        </fieldset>
      </form>
      <p
        v-if="notice?.place === 'form'"
        :role="notice.failed ? 'alert' : 'status'"
        class="text-sm"
        :class="notice.failed ? 'text-destructive' : 'text-muted-foreground'"
      >
        {{ notice.text }}
      </p>
    </section>
  </div>
</template>
