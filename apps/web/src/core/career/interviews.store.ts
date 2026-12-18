import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  InterviewDraftSchema,
  InterviewSchema,
  interviewSearchKey,
  type Interview,
  type InterviewDraft,
  type InterviewStatus,
} from '@lifeos/contracts'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  subscribeOrg,
  updateOrg,
  type Owner,
} from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ConflictError, newRecordId, type Subscription } from '@/core/work/work.repo'

/**
 * Entrevistas de candidaturas (ADR-053). Ficam em users/{uid}/interviews. Toda escrita passa pelo
 * contrato InterviewDraftSchema; a atualização envia o registro inteiro, porque as regras exigem
 * todos os campos.
 */
export const useInterviewsStore = defineStore('interviews', () => {
  const interviews = ref<Interview[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  /** Verdadeiro quando a assinatura da conta está aberta. */
  const ready = ref(false)
  let uid: string | null = null
  let subs: Subscription[] = []

  function reportError(message: string): void {
    error.value = message
  }

  /** Abre a assinatura da conta. Repetir com a mesma conta não faz nada. */
  function start(id: string): void {
    if (id === uid) return
    stop()
    uid = id
    ready.value = true
    const owner: Owner = { uid: id }
    subs = [
      subscribeOrg(owner, 'interviews', InterviewSchema, {
        onData(list) {
          interviews.value = list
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
    interviews.value = []
  }

  async function run(action: () => Promise<void>, fallback: string): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      await action()
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ConflictError
      actionError.value = keepMessage ? cause.message : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  function currentUid(): string {
    if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
    return uid
  }

  function parseDraft(input: unknown): InterviewDraft {
    const result = InterviewDraftSchema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  function fieldsOf(draft: InterviewDraft): Record<string, unknown> {
    return {
      applicationId: draft.applicationId,
      scheduledAt: draft.scheduledAt,
      kind: draft.kind,
      format: draft.format,
      place: draft.place,
      status: draft.status,
      notes: draft.notes,
      searchKey: interviewSearchKey(draft),
    }
  }

  function draftOf(interview: Interview): Record<string, unknown> {
    return {
      applicationId: interview.applicationId,
      scheduledAt: interview.scheduledAt,
      kind: interview.kind,
      format: interview.format,
      place: interview.place,
      status: interview.status,
      notes: interview.notes,
    }
  }

  function createInterview(input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'interviews', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        ...fieldsOf(draft),
      })
    }, 'Não foi possível agendar a entrevista agora.')
  }

  /** Registra o desfecho (realizada ou cancelada) ou volta a marcar como agendada. */
  function setStatus(interview: Interview, status: InterviewStatus): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft({ ...draftOf(interview), status })
      await updateOrg(
        { uid: currentUid() },
        'interviews',
        interview.id,
        interview.version,
        fieldsOf(draft),
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível atualizar a entrevista agora.')
  }

  return { interviews, error, actionError, isBusy, ready, start, stop, createInterview, setStatus }
})
