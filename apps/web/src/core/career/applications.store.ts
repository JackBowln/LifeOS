import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  ApplicationDraftSchema,
  ApplicationSchema,
  applicationSearchKey,
  type Application,
  type ApplicationDraft,
  type ApplicationStage,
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
import { isSentStage } from './applications.logic'

type ApplicationState = 'active' | 'archived' | 'deleted'

/**
 * Candidaturas de emprego (ADR-048). Ficam em users/{uid}, privadas. Toda escrita passa pelo
 * contrato ApplicationDraftSchema, inclusive mudança de etapa e de contato, para que as mesmas
 * regras valham em todos os caminhos.
 */
export const useApplicationsStore = defineStore('applications', () => {
  const applications = ref<Application[]>([])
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
      subscribeOrg(owner, 'applications', ApplicationSchema, {
        onData(list) {
          applications.value = list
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
    applications.value = []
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

  function parseDraft(input: unknown): ApplicationDraft {
    const result = ApplicationDraftSchema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  function fieldsOf(draft: ApplicationDraft): Record<string, unknown> {
    return {
      company: draft.company,
      role: draft.role,
      url: draft.url,
      location: draft.location,
      workModel: draft.workModel,
      salaryText: draft.salaryText,
      contact: draft.contact,
      stage: draft.stage,
      appliedAt: draft.appliedAt,
      lastContactAt: draft.lastContactAt,
      notes: draft.notes,
      searchKey: applicationSearchKey(draft),
    }
  }

  /** Campos de edição de um registro existente, para montar o rascunho que será validado. */
  function draftOf(application: Application): Record<string, unknown> {
    return {
      company: application.company,
      role: application.role,
      url: application.url,
      location: application.location,
      workModel: application.workModel,
      salaryText: application.salaryText,
      contact: application.contact,
      stage: application.stage,
      appliedAt: application.appliedAt,
      lastContactAt: application.lastContactAt,
      notes: application.notes,
    }
  }

  function createApplication(input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'applications', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        ...fieldsOf(draft),
      })
    }, 'Não foi possível salvar a candidatura agora.')
  }

  function updateApplication(application: Application, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      await updateOrg(
        { uid: currentUid() },
        'applications',
        application.id,
        application.version,
        fieldsOf(draft),
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível salvar a candidatura agora.')
  }

  /**
   * Muda a etapa. Ao entrar numa etapa de envio sem data, a data de hoje é usada como envio, para
   * que o follow-up comece a contar.
   */
  function changeStage(
    application: Application,
    stage: ApplicationStage,
    today: string,
  ): Promise<boolean> {
    return run(async () => {
      const current: Record<string, unknown> = { ...draftOf(application), stage }
      if (isSentStage(stage) && !application.appliedAt) current.appliedAt = today
      const draft = parseDraft(current)
      await updateOrg(
        { uid: currentUid() },
        'applications',
        application.id,
        application.version,
        fieldsOf(draft),
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível mudar a etapa agora.')
  }

  /** Registra um contato com a empresa na data informada (civil, AAAA-MM-DD). */
  function markContact(application: Application, date: string): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft({ ...draftOf(application), lastContactAt: date })
      await updateOrg(
        { uid: currentUid() },
        'applications',
        application.id,
        application.version,
        fieldsOf(draft),
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível registrar o contato agora.')
  }

  /** Arquivar mantém o histórico; excluir vai para a lixeira. */
  function setApplicationState(
    application: Application,
    state: ApplicationState,
  ): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateOrg(
        { uid: currentUid() },
        'applications',
        application.id,
        application.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar a candidatura agora.')
  }

  function clearActionError(): void {
    actionError.value = null
  }

  /** Mensagem de validação da própria tela, exibida no mesmo lugar dos erros do store. */
  function reportActionError(message: string): void {
    actionError.value = message
  }

  return {
    applications,
    error,
    actionError,
    isBusy,
    ready,
    start,
    stop,
    createApplication,
    updateApplication,
    changeStage,
    markContact,
    setApplicationState,
    clearActionError,
    reportActionError,
  }
})
