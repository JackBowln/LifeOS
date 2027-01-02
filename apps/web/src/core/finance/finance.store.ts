import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  FinanceBudgetDraftSchema,
  FinanceBudgetSchema,
  RecurringExpenseDraftSchema,
  RecurringExpenseSchema,
  TransactionDraftSchema,
  TransactionSchema,
  searchKeyOf,
  transactionSearchKey,
  type FinanceBudget,
  type RecurringExpense,
  type RecurringStatus,
  type Transaction,
  type TransactionDraft,
} from '@lifeos/contracts'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  createOrgAndUpdate,
  createOrgBatch,
  createOrgIfAbsent,
  subscribeOrg,
  updateOrg,
  type Owner,
} from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { dueFrom, financeBudgetId, followingDue, recurringTransactionId } from './finance.logic'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'

/**
 * Lançamentos financeiros (ADR-054). Ficam em users/{uid}/transactions. Toda escrita passa por
 * TransactionDraftSchema. Excluir é ir para a lixeira: o registro muda de estado, nunca some.
 */
export const useFinanceStore = defineStore('finance', () => {
  const transactions = ref<Transaction[]>([])
  /** Orçamentos da conta, inclusive os removidos. Nulo enquanto não carregam ou se falharem. */
  const budgets = ref<FinanceBudget[] | null>(null)
  const budgetsError = ref<string | null>(null)
  /** Despesas recorrentes. Nulo enquanto não carregam ou se falharem. */
  const recurring = ref<RecurringExpense[] | null>(null)
  const recurringError = ref<string | null>(null)
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const ready = ref(false)
  /** Verdadeiro quando a primeira resposta da lista já chegou. */
  const loaded = ref(false)
  let uid: string | null = null
  /** Mês (AAAA-MM) dos lançamentos carregados; nulo quando todos foram carregados. */
  let onlyMonth: string | null = null
  let subs: Subscription[] = []

  function reportError(message: string): void {
    error.value = message
  }

  /**
   * Abre a assinatura da conta, com todos os lançamentos ou só os de `month` (ADR-087). Não faz nada
   * se o que já está aberto cobre o pedido.
   */
  function start(id: string, month: string | null = null): void {
    if (id === uid && (onlyMonth === null || onlyMonth === month)) return
    stop()
    uid = id
    onlyMonth = month
    ready.value = true
    const owner: Owner = { uid: id }
    subs = [
      subscribeOrg(
        owner,
        'transactions',
        TransactionSchema,
        {
          onData(list) {
            transactions.value = list
            loaded.value = true
          },
          onError: reportError,
        },
        // Datas civis AAAA-MM-DD ordenam como texto: o dia 31 cobre qualquer mês.
        month ? { field: 'date', from: `${month}-01`, to: `${month}-31` } : undefined,
      ),
      // Falha aqui não derruba os lançamentos: a tela avisa só na parte dos orçamentos.
      subscribeOrg(owner, 'financeBudgets', FinanceBudgetSchema, {
        onData(list) {
          budgets.value = list
          budgetsError.value = null
        },
        onError(message) {
          budgetsError.value = message
        },
      }),
      subscribeOrg(owner, 'recurringExpenses', RecurringExpenseSchema, {
        onData(list) {
          recurring.value = list
          recurringError.value = null
        },
        onError(message) {
          recurringError.value = message
        },
      }),
    ]
  }

  function stop(): void {
    subs.forEach((unsubscribe) => unsubscribe())
    subs = []
    uid = null
    ready.value = false
    transactions.value = []
    budgets.value = null
    budgetsError.value = null
    recurring.value = null
    recurringError.value = null
    loaded.value = false
    error.value = null
  }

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

  function parseDraft(input: unknown): TransactionDraft {
    const result = TransactionDraftSchema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  function fieldsOf(draft: TransactionDraft): Record<string, unknown> {
    return {
      kind: draft.kind,
      amountCents: draft.amountCents,
      date: draft.date,
      category: draft.category,
      description: draft.description,
      searchKey: transactionSearchKey(draft),
    }
  }

  function createTransaction(input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'transactions', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        ...fieldsOf(draft),
      })
    }, 'Não foi possível registrar o lançamento agora.')
  }

  /** Grava os lançamentos importados num lote: tudo ou nada. */
  function importTransactions(inputs: readonly unknown[]): Promise<boolean> {
    return run(async () => {
      const by = currentUid()
      const now = new Date().toISOString()
      const records = inputs.map((input) => {
        const id = newRecordId()
        const control = controlFieldsFor({ ownerId: by }, id, by, now)
        return { id, data: { ...control, ...fieldsOf(parseDraft(input)) } }
      })
      await createOrgBatch({ uid: by }, 'transactions', records)
    }, 'Não foi possível importar os lançamentos agora. Nada foi gravado.')
  }

  /** Edita um lançamento. A versão lida vai junto: edição concorrente vira conflito, não sobrescrita. */
  function updateTransaction(transaction: Transaction, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      const by = currentUid()
      await updateOrg(
        { uid: by },
        'transactions',
        transaction.id,
        transaction.version,
        fieldsOf(draft),
        by,
        new Date().toISOString(),
      )
    }, 'Não foi possível salvar o lançamento agora.')
  }

  /** Vai para a lixeira ou volta dela. O registro continua existindo nos dois casos. */
  function setState(transaction: Transaction, state: 'active' | 'deleted'): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateOrg(
        { uid: currentUid() },
        'transactions',
        transaction.id,
        transaction.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar o lançamento agora.')
  }

  /** Cria o orçamento da categoria ou troca o limite do que já existe, inclusive se foi removido. */
  function saveBudget(input: unknown): Promise<boolean> {
    return run(async () => {
      const result = FinanceBudgetDraftSchema.safeParse(input)
      if (!result.success)
        throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
      const draft = result.data
      const by = currentUid()
      const now = new Date().toISOString()
      const id = await financeBudgetId(draft.category)
      const current = budgets.value?.find((budget) => budget.id === id)
      if (current) {
        const changes = { ...draft, state: 'active', deletedAt: null }
        await updateOrg({ uid: by }, 'financeBudgets', id, current.version, changes, by, now)
      } else {
        await createOrgIfAbsent({ uid: by }, 'financeBudgets', id, {
          ...controlFieldsFor({ ownerId: by }, id, by, now),
          ...draft,
          searchKey: searchKeyOf(draft.category),
        })
      }
    }, 'Não foi possível salvar o orçamento agora.')
  }

  function removeBudget(budget: FinanceBudget): Promise<boolean> {
    return run(async () => {
      const by = currentUid()
      const now = new Date().toISOString()
      const changes = { state: 'deleted', deletedAt: now }
      await updateOrg({ uid: by }, 'financeBudgets', budget.id, budget.version, changes, by, now)
    }, 'Não foi possível remover o orçamento agora.')
  }

  /** Cria ou edita uma despesa recorrente. O dia do vencimento sai da data escolhida. */
  function saveRecurring(expense: RecurringExpense | null, input: unknown): Promise<boolean> {
    return run(async () => {
      const result = RecurringExpenseDraftSchema.safeParse(input)
      if (!result.success)
        throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
      const draft = result.data
      const by = currentUid()
      const now = new Date().toISOString()
      // Sem mudar a data, o dia 31 que hoje cai em 28 de fevereiro continua 31.
      const dueDay =
        expense?.nextDue === draft.nextDue ? expense.dueDay : Number(draft.nextDue.slice(8))
      const fields = { ...draft, dueDay, searchKey: transactionSearchKey(draft) }
      if (expense) {
        const { id, version } = expense
        await updateOrg({ uid: by }, 'recurringExpenses', id, version, fields, by, now)
      } else {
        const id = newRecordId()
        await createOrg({ uid: by }, 'recurringExpenses', id, {
          ...controlFieldsFor({ ownerId: by }, id, by, now),
          ...fields,
          status: 'active',
        })
      }
    }, 'Não foi possível salvar a despesa recorrente agora.')
  }

  function changeRecurring(
    expense: RecurringExpense,
    changes: Partial<Pick<RecurringExpense, 'status' | 'nextDue'>>,
  ): Promise<boolean> {
    return run(async () => {
      const by = currentUid()
      const { id, version } = expense
      const now = new Date().toISOString()
      await updateOrg({ uid: by }, 'recurringExpenses', id, version, changes, by, now)
    }, 'Não foi possível atualizar a despesa recorrente agora.')
  }

  /** Pausa, encerra ou volta a valer. Ao voltar, os vencimentos que passaram não são cobrados. */
  function setRecurringStatus(
    expense: RecurringExpense,
    status: RecurringStatus,
    today: string,
  ): Promise<boolean> {
    return changeRecurring(
      expense,
      status === 'active' ? { status, nextDue: dueFrom(expense, today) } : { status },
    )
  }

  /** Passa para o vencimento seguinte sem lançar nada. */
  function skipRecurring(expense: RecurringExpense): Promise<boolean> {
    return changeRecurring(expense, { nextDue: followingDue(expense) })
  }

  /** Grava o lançamento confirmado e avança o vencimento, juntos. Um por mês de vencimento. */
  function registerRecurring(expense: RecurringExpense, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      const by = currentUid()
      const id = recurringTransactionId(expense)
      const existing = transactions.value.find((transaction) => transaction.id === id)
      if (existing)
        throw new ValidationError(
          existing.state === 'deleted'
            ? 'Este vencimento já foi lançado e está na lixeira. Restaure o lançamento por lá.'
            : 'Este vencimento já foi lançado. Edite a data do próximo vencimento.',
        )
      const now = new Date().toISOString()
      await createOrgAndUpdate(
        { uid: by },
        {
          name: 'transactions',
          id,
          data: { ...controlFieldsFor({ ownerId: by }, id, by, now), ...fieldsOf(draft) },
        },
        {
          name: 'recurringExpenses',
          id: expense.id,
          version: expense.version,
          changes: { nextDue: followingDue(expense) },
        },
        by,
        now,
      )
    }, 'Não foi possível registrar o lançamento agora.')
  }

  return {
    transactions,
    budgets,
    budgetsError,
    recurring,
    recurringError,
    saveRecurring,
    setRecurringStatus,
    skipRecurring,
    registerRecurring,
    saveBudget,
    removeBudget,
    error,
    actionError,
    isBusy,
    ready,
    loaded,
    start,
    stop,
    createTransaction,
    importTransactions,
    updateTransaction,
    setState,
  }
})
