<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { Archive, Plus, Trash2 } from 'lucide-vue-next'
import type { StudyCourse } from '@lifeos/contracts'
import { useStudiesStore } from '@/core/studies/studies.store'
import { useStudiesData } from '@/core/studies/useStudiesData'
import {
  COURSE_KIND_LABEL,
  courseProgress,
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
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import CourseDetail from './CourseDetail.vue'
import CourseSheet from './CourseSheet.vue'
import { dateText } from '@/shared/lib/format'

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

const sheet = useTemplateRef('sheet')
const problem = ref<string | null>(null)

async function setState(course: StudyCourse, state: View): Promise<void> {
  problem.value = null
  if (state === 'deleted') {
    await toast.removeWithUndo(course, {
      store,
      list: () => store.courses,
      remove: () => store.setState('studyCourses', course, 'deleted'),
      restore: (latest) => store.setState('studyCourses', latest, course.state),
      removed: `${course.title}: enviado para a lixeira.`,
      restored: `${course.title}: restaurado.`,
    })
  } else {
    const done = { active: 'de volta aos cursos em andamento', archived: 'arquivado' }
    if (await store.setState('studyCourses', course, state))
      toast.show({ text: `${course.title}: ${done[state]}.` })
    else problem.value = store.actionError
  }
}

const menuOf = (course: StudyCourse) => [
  ...(course.state === 'active'
    ? [{ label: 'Arquivar', icon: Archive, run: () => setState(course, 'archived') }]
    : []),
  { label: 'Enviar para a lixeira', icon: Trash2, run: () => setState(course, 'deleted') },
]
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Estudos"
      description="Cursos, faculdade e carta de condução, com prazos e progresso. Tudo fica privado na sua conta."
    >
      <template #actions>
        <Button size="sm" :disabled="!store.ready" @click="sheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Novo curso
        </Button>
      </template>
    </PageHeader>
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
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando cursos…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{
          view === 'active'
            ? 'Nenhum curso. Toque em Novo curso para criar o primeiro.'
            : 'Nada por aqui.'
        }}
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
                @click="sheet?.open(course)"
              >
                Editar
              </Button>
            </template>
            <Button
              v-if="view !== 'active'"
              variant="outline"
              size="sm"
              :aria-label="`${view === 'archived' ? 'Reativar' : 'Restaurar'} curso ${course.title}`"
              :disabled="store.isBusy"
              @click="setState(course, 'active')"
            >
              {{ view === 'archived' ? 'Reativar' : 'Restaurar' }}
            </Button>
            <ActionMenu
              v-if="view !== 'deleted'"
              :label="`Mais ações de ${course.title}`"
              :disabled="store.isBusy"
              :items="menuOf(course)"
            />
          </div>
          <CourseDetail
            v-if="openId === course.id && view !== 'deleted'"
            :course="course"
            :progress-class="progressClass"
          />
        </li>
      </ul>
    </section>

    <CourseSheet ref="sheet" />
  </div>
</template>
