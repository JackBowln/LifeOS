import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import type { z } from 'zod'
import {
  CheckinDraftSchema,
  HabitCheckinSchema,
  HabitDraftSchema,
  HabitSchema,
  checkinIdOf,
  habitSearchKey,
  type Habit,
  type HabitCheckin,
  type HabitDraft,
} from '@lifeos/contracts'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  deleteOrg,
  subscribeOrg,
  updateOrg,
  upsertOrg,
  type Owner,
} from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'
import { type CheckinsByDate } from './habits.logic'

type HabitState = 'active' | 'archived' | 'deleted'

const NO_CHECKINS: CheckinsByDate = new Map()

/**
 * Estado dos hábitos pessoais (ADR-045). Hábitos e check-ins ficam em users/{uid}, sem espaço.
 * Os check-ins são carregados por completo, para que sequências e taxas não percam dias (ADR-055).
 */
export const useHabitsStore = defineStore('habits', () => {
  const habits = ref<Habit[]>([])
  const checkins = ref<HabitCheckin[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  /** Verdadeiro quando as assinaturas da conta estão abertas. */
  const ready = ref(false)
  const received = reactive({ habits: false, checkins: false })
  /** Verdadeiro quando a primeira resposta das duas listas já chegou. */
  const loaded = computed(() => received.habits && received.checkins)
  let uid: string | null = null
  /** Data única dos check-ins carregados; nulo quando todos foram carregados. */
  let onlyDate: string | null = null
  let subs: Subscription[] = []

  /** Índice de check-ins por hábito e data, para leituras rápidas nas telas. */
  const index = computed(() => {
    const byHabit = new Map<string, Map<string, HabitCheckin>>()
    for (const item of checkins.value) {
      const byDate = byHabit.get(item.habitId) ?? new Map<string, HabitCheckin>()
      byDate.set(item.date, item)
      byHabit.set(item.habitId, byDate)
    }
    return byHabit
  })

  function checkinsOf(habitId: string): CheckinsByDate {
    return index.value.get(habitId) ?? NO_CHECKINS
  }

  function reportError(message: string): void {
    error.value = message
  }

  /**
   * Abre as assinaturas da conta, com todos os check-ins ou só os de `date` (ADR-086). Não faz nada
   * se o que já está aberto cobre o pedido.
   */
  function start(id: string, date: string | null = null): void {
    if (id === uid && (onlyDate === null || onlyDate === date)) return
    stop()
    uid = id
    onlyDate = date
    ready.value = true
    const owner: Owner = { uid: id }
    subs = [
      subscribeOrg(owner, 'habits', HabitSchema, {
        onData(list) {
          habits.value = list
          received.habits = true
        },
        onError: reportError,
      }),
      subscribeOrg(
        owner,
        'habitCheckins',
        HabitCheckinSchema,
        {
          onData(list) {
            checkins.value = list
            received.checkins = true
          },
          onError: reportError,
        },
        date ? { field: 'date', value: date } : undefined,
      ),
    ]
  }

  function stop(): void {
    subs.forEach((unsubscribe) => unsubscribe())
    subs = []
    uid = null
    ready.value = false
    habits.value = []
    checkins.value = []
    received.habits = received.checkins = false
  }

  // ---------- Escrita ----------

  async function run(action: () => Promise<void>, fallback: string): Promise<boolean> {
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

  function habitFields(draft: HabitDraft): Record<string, unknown> {
    return {
      name: draft.name,
      kind: draft.kind,
      unit: draft.unit,
      target: draft.target,
      weekdays: draft.weekdays,
      routine: draft.routine,
      reminderTime: draft.reminderTime,
      searchKey: habitSearchKey(draft),
    }
  }

  function createHabit(input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(HabitDraftSchema, input)
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'habits', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        ...habitFields(draft),
      })
    }, 'Não foi possível salvar o hábito agora.')
  }

  function updateHabit(habit: Habit, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(HabitDraftSchema, input)
      await updateOrg(
        { uid: currentUid() },
        'habits',
        habit.id,
        habit.version,
        habitFields(draft),
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível salvar o hábito agora.')
  }

  /** Arquivar mantém o histórico e tira o hábito da lista de hoje; excluir vai para a lixeira. */
  function setHabitState(habit: Habit, state: HabitState): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateOrg(
        { uid: currentUid() },
        'habits',
        habit.id,
        habit.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar o hábito agora.')
  }

  /**
   * Registra o dia do hábito. Binário grava 1 quando feito; pausa grava 0. Repetir no mesmo dia
   * troca o registro, porque o identificador é o hábito mais a data.
   */
  function recordCheckin(habit: Habit, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(CheckinDraftSchema, input)
      const by = currentUid()
      const value = draft.status === 'pausa' ? 0 : habit.kind === 'binary' ? 1 : draft.value
      const record = parse(HabitCheckinSchema, {
        id: checkinIdOf(habit.id, draft.date),
        ownerId: by,
        habitId: habit.id,
        date: draft.date,
        status: draft.status,
        value,
        schemaVersion: 1,
        updatedAt: new Date().toISOString(),
        updatedBy: by,
      })
      await upsertOrg({ uid: by }, 'habitCheckins', record.id, record)
    }, 'Não foi possível registrar agora.')
  }

  /** Desfaz o registro de um dia, voltando a "sem registro". */
  function removeCheckin(habit: Habit, date: string): Promise<boolean> {
    return run(
      () => deleteOrg({ uid: currentUid() }, 'habitCheckins', checkinIdOf(habit.id, date)),
      'Não foi possível desfazer agora.',
    )
  }

  function clearActionError(): void {
    actionError.value = null
  }

  /** Mensagem de validação da própria tela (ex.: campo vazio), exibida no mesmo lugar dos erros do store. */
  function reportActionError(message: string): void {
    actionError.value = message
  }

  return {
    habits,
    checkins,
    error,
    actionError,
    isBusy,
    ready,
    loaded,
    checkinsOf,
    start,
    stop,
    createHabit,
    updateHabit,
    setHabitState,
    recordCheckin,
    removeCheckin,
    clearActionError,
    reportActionError,
  }
})
