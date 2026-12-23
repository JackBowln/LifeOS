import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { z } from 'zod'
import {
  FocusAdjustmentDraftSchema,
  FocusSessionSchema,
  FocusStartSchema,
  ADJUSTMENTS_MAX,
  searchKeyOf,
  type FocusAdjustment,
  type FocusSession,
} from '@lifeos/contracts'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import { createOrg, subscribeOrg, updateOrg } from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'
import { canAdjust, plannedSeconds, recordedSeconds } from './focus.logic'

const ACTIVE = ['running', 'paused'] as const

/**
 * Estado de foco e pausas (ADR-046). Sessões ficam em users/{uid}/focusSessions. Cada mudança de
 * status grava o tempo acumulado e o instante da corrida; a escrita usa controle de versão, então
 * duas abas não encerram a mesma sessão duas vezes.
 */
export const useFocusStore = defineStore('focus', () => {
  const sessions = ref<FocusSession[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const ready = ref(false)
  let uid: string | null = null
  let subs: Subscription[] = []

  /** A sessão em andamento (correndo ou pausada). Só existe uma por vez. */
  const active = computed<FocusSession | null>(() => {
    const open = sessions.value.filter((item) =>
      (ACTIVE as readonly string[]).includes(item.status),
    )
    return open.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0] ?? null
  })

  /** Sessões encerradas, da mais recente para a mais antiga. */
  const history = computed<FocusSession[]>(() =>
    sessions.value
      .filter((item) => item.status === 'completed' || item.status === 'cancelled')
      .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)),
  )

  function reportError(message: string): void {
    error.value = message
  }

  /** Abre a assinatura das sessões da conta. Repetir com a mesma conta não faz nada. */
  function connect(id: string): void {
    if (id === uid) return
    disconnect()
    uid = id
    subs = [
      subscribeOrg({ uid: id }, 'focusSessions', FocusSessionSchema, {
        onData(list) {
          sessions.value = list
          // Só depois da primeira resposta: antes dela, uma sessão já em andamento passaria
          // despercebida, e iniciar outra contaria os mesmos minutos duas vezes.
          ready.value = true
        },
        onError: reportError,
      }),
    ]
  }

  function disconnect(): void {
    subs.forEach((unsubscribe) => unsubscribe())
    subs = []
    uid = null
    ready.value = false
    sessions.value = []
  }

  // ---------- Escrita ----------

  async function run(action: () => Promise<unknown>, fallback: string): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      await action()
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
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

  function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
    const result = schema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  function changeStatus(
    session: FocusSession,
    changes: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<number> {
    return updateOrg(
      { uid: currentUid() },
      'focusSessions',
      session.id,
      session.version,
      changes,
      currentUid(),
      now.toISOString(),
    )
  }

  /** Tempo acumulado até agora, limitado ao bloco planejado. */
  function accumulated(session: FocusSession, now: Date): number {
    return Math.min(plannedSeconds(session), recordedSeconds(session, now))
  }

  /** Inicia um bloco de foco ou pausa. Só uma sessão em andamento por vez. */
  function startSession(input: unknown): Promise<boolean> {
    return run(async () => {
      if (!ready.value) throw new ValidationError('Aguarde o carregamento das sessões.')
      if (active.value) throw new ValidationError('Encerre a sessão atual antes de iniciar outra.')
      const draft = parse(FocusStartSchema, input)
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'focusSessions', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        kind: draft.kind,
        status: 'running',
        subject: draft.subject,
        link: draft.link,
        plannedMinutes: draft.plannedMinutes,
        startedAt: now,
        runningSince: now,
        elapsedSeconds: 0,
        endedAt: null,
        adjustments: [],
        searchKey: searchKeyOf(
          draft.subject,
          draft.link?.task?.title ?? '',
          draft.link?.project?.title ?? '',
        ),
      })
    }, 'Não foi possível iniciar agora.')
  }

  function pause(session: FocusSession): Promise<boolean> {
    return run(async () => {
      if (session.status !== 'running') return
      const now = new Date()
      await changeStatus(
        session,
        { status: 'paused', runningSince: null, elapsedSeconds: accumulated(session, now) },
        now,
      )
    }, 'Não foi possível pausar agora.')
  }

  function resume(session: FocusSession): Promise<boolean> {
    return run(async () => {
      if (session.status !== 'paused') return
      const now = new Date()
      await changeStatus(session, { status: 'running', runningSince: now.toISOString() }, now)
    }, 'Não foi possível retomar agora.')
  }

  /**
   * Encerra o bloco no fim planejado. `endedAt` é o instante do fim (não o da leitura), então um
   * bloco que terminou com a página fechada fica com o horário certo. Sessão já encerrada: nada a fazer.
   */
  function complete(session: FocusSession, endedAt: Date): Promise<boolean> {
    return run(async () => {
      if (session.status !== 'running') return
      await changeStatus(
        session,
        {
          status: 'completed',
          runningSince: null,
          elapsedSeconds: plannedSeconds(session),
          endedAt: endedAt.toISOString(),
        },
        new Date(),
      )
    }, 'Não foi possível encerrar agora.')
  }

  function cancel(session: FocusSession): Promise<boolean> {
    return run(async () => {
      if (session.status !== 'running' && session.status !== 'paused') return
      const now = new Date()
      await changeStatus(
        session,
        {
          status: 'cancelled',
          runningSince: null,
          elapsedSeconds: accumulated(session, now),
          endedAt: now.toISOString(),
        },
        now,
      )
    }, 'Não foi possível cancelar agora.')
  }

  /** Ajuste manual em minutos, com motivo. Fica na lista de ajustes, que não encolhe. */
  function adjust(session: FocusSession, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(FocusAdjustmentDraftSchema, input)
      if (!canAdjust(session)) throw new ValidationError('Ajuste só depois que a sessão termina.')
      if (session.adjustments.length >= ADJUSTMENTS_MAX)
        throw new ValidationError('Limite de ajustes atingido para esta sessão.')
      const now = new Date()
      const entry: FocusAdjustment = {
        at: now.toISOString(),
        seconds: draft.minutes * 60,
        reason: draft.reason,
      }
      await changeStatus(session, { adjustments: [...session.adjustments, entry] }, now)
    }, 'Não foi possível salvar o ajuste agora.')
  }

  function clearActionError(): void {
    actionError.value = null
  }

  /** Mensagem de validação da tela, exibida no mesmo lugar dos erros do store. */
  function reportActionError(message: string): void {
    actionError.value = message
  }

  return {
    sessions,
    active,
    history,
    error,
    actionError,
    isBusy,
    ready,
    connect,
    disconnect,
    startSession,
    pause,
    resume,
    complete,
    cancel,
    adjust,
    clearActionError,
    reportActionError,
  }
})
