import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { z } from 'zod'
import {
  ENTRY_KINDS_OF,
  StudyCourseDraftSchema,
  StudyCourseSchema,
  StudyEntryDraftSchema,
  StudyEntrySchema,
  studyCourseSearchKey,
  studyEntrySearchKey,
  type StudyCourse,
  type StudyEntry,
  type StudyEntryStatus,
} from '@lifeos/contracts'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  subscribeOrg,
  updateOrg,
  type OrgName,
} from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'

/**
 * Estudos (ADR-119). Cursos e etapas ficam em users/{uid}. Toda escrita passa pelo contrato; o tipo
 * da etapa é conferido aqui, porque depende do curso.
 */
export const useStudiesStore = defineStore('studies', () => {
  const courses = ref<StudyCourse[]>([])
  const entries = ref<StudyEntry[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const ready = ref(false)
  /** A lista já veio: antes disso, vazia não quer dizer que não há nada. */
  const loaded = ref(false)
  let uid: string | null = null
  let subs: Subscription[] = []

  function reportError(message: string): void {
    error.value = message
  }

  function start(id: string): void {
    if (id === uid) return
    stop()
    uid = id
    ready.value = true
    subs = [
      subscribeOrg({ uid: id }, 'studyCourses', StudyCourseSchema, {
        onData(list) {
          courses.value = list
          loaded.value = true
        },
        onError: reportError,
      }),
      subscribeOrg({ uid: id }, 'studyEntries', StudyEntrySchema, {
        onData(list) {
          entries.value = list
        },
        onError: reportError,
      }),
    ]
  }

  function stop(): void {
    subs.forEach((unsubscribe) => unsubscribe())
    subs = []
    uid = null
    ready.value = false
    loaded.value = false
    error.value = null
    courses.value = []
    entries.value = []
  }

  async function run(action: (by: string) => Promise<unknown>, fallback: string): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
      await action(uid)
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
      actionError.value = keepMessage ? cause.message : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
    const result = schema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  /** Cria quando não há registro atual; senão, atualiza com a versão esperada. */
  function write(
    name: OrgName,
    current: { id: string; version: number } | null,
    fields: Record<string, unknown>,
    by: string,
  ): Promise<unknown> {
    const now = new Date().toISOString()
    if (current) return updateOrg({ uid: by }, name, current.id, current.version, fields, by, now)
    const id = newRecordId()
    return createOrg({ uid: by }, name, id, {
      ...controlFieldsFor({ ownerId: by }, id, by, now),
      ...fields,
    })
  }

  /** O tipo do curso não muda depois de criado: as etapas dependem dele. */
  function saveCourse(current: StudyCourse | null, input: unknown): Promise<boolean> {
    return run((by) => {
      const draft = parse(StudyCourseDraftSchema, input)
      if (current && current.kind !== draft.kind)
        throw new ValidationError('O tipo do curso não muda depois de criado.')
      return write(
        'studyCourses',
        current,
        { ...draft, searchKey: studyCourseSearchKey(draft) },
        by,
      )
    }, 'Não foi possível salvar o curso agora.')
  }

  function saveEntry(current: StudyEntry | null, input: unknown): Promise<boolean> {
    return run((by) => {
      const draft = parse(StudyEntryDraftSchema, input)
      const course = courses.value.find((item) => item.id === draft.courseId)
      if (!course || !ENTRY_KINDS_OF[course.kind].includes(draft.kind))
        throw new ValidationError('Este tipo de etapa não vale para o curso escolhido.')
      return write('studyEntries', current, { ...draft, searchKey: studyEntrySearchKey(draft) }, by)
    }, 'Não foi possível salvar a etapa agora.')
  }

  function setEntryStatus(entry: StudyEntry, status: StudyEntryStatus): Promise<boolean> {
    return run(
      (by) => write('studyEntries', entry, { status }, by),
      'Não foi possível atualizar a etapa agora.',
    )
  }

  function setState(
    name: 'studyCourses' | 'studyEntries',
    record: { id: string; version: number },
    state: 'active' | 'archived' | 'deleted',
  ): Promise<boolean> {
    return run(
      (by) =>
        write(
          name,
          record,
          { state, deletedAt: state === 'deleted' ? new Date().toISOString() : null },
          by,
        ),
      'Não foi possível atualizar agora.',
    )
  }

  return {
    courses,
    entries,
    error,
    actionError,
    isBusy,
    ready,
    loaded,
    start,
    stop,
    saveCourse,
    saveEntry,
    setEntryStatus,
    setState,
  }
})
