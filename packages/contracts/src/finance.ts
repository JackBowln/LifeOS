import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { searchKeyOf } from './work'

/**
 * Finanças pessoais (Fase 6, ADR-054). Lançamentos ficam em users/{uid}/transactions, privados. Valores
 * são sempre inteiros em centavos: nunca ponto flutuante. Divisão de despesas entre pessoas fica para
 * o corte de espaços compartilhados.
 */

export const TRANSACTION_KINDS = ['receita', 'despesa'] as const
export type TransactionKind = (typeof TRANSACTION_KINDS)[number]

/** Limite de um lançamento: R$ 1 bilhão, em centavos. */
export const TRANSACTION_AMOUNT_MAX_CENTS = 100_000_000_000
export const TRANSACTION_CATEGORY_MAX = 40
export const TRANSACTION_DESCRIPTION_MAX = 200

export const TransactionDraftSchema = z.object({
  kind: z.enum(TRANSACTION_KINDS),
  amountCents: z
    .number()
    .int('Use centavos inteiros')
    .min(1, 'Informe um valor maior que zero')
    .max(TRANSACTION_AMOUNT_MAX_CENTS, 'Valor acima do limite'),
  date: CivilDateSchema,
  category: z
    .string()
    .trim()
    .min(1, 'Informe a categoria')
    .max(TRANSACTION_CATEGORY_MAX, `Use até ${TRANSACTION_CATEGORY_MAX} caracteres`),
  description: z
    .string()
    .trim()
    .min(1, 'Informe a descrição')
    .max(TRANSACTION_DESCRIPTION_MAX, `Use até ${TRANSACTION_DESCRIPTION_MAX} caracteres`),
})
export type TransactionDraft = z.output<typeof TransactionDraftSchema>

export const TransactionSchema = PersonalRecordBaseSchema.extend({
  kind: z.enum(TRANSACTION_KINDS),
  amountCents: z.number().int().min(1).max(TRANSACTION_AMOUNT_MAX_CENTS),
  date: CivilDateSchema,
  category: z.string().min(1).max(TRANSACTION_CATEGORY_MAX),
  description: z.string().min(1).max(TRANSACTION_DESCRIPTION_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Transaction = z.infer<typeof TransactionSchema>

export function transactionSearchKey(
  draft: Pick<TransactionDraft, 'category' | 'description'>,
): string {
  return searchKeyOf(draft.category, draft.description)
}

/** Orçamento mensal de uma categoria de despesa (ADR-126), em users/{uid}/financeBudgets. */
export const FinanceBudgetDraftSchema = z.object({
  category: TransactionDraftSchema.shape.category,
  limitCents: TransactionDraftSchema.shape.amountCents,
})
export type FinanceBudgetDraft = z.output<typeof FinanceBudgetDraftSchema>

export const FinanceBudgetSchema = PersonalRecordBaseSchema.extend({
  category: z.string().min(1).max(TRANSACTION_CATEGORY_MAX),
  limitCents: z.number().int().min(1).max(TRANSACTION_AMOUNT_MAX_CENTS),
  /** Categoria sem acentos nem maiúsculas (`searchKeyOf`): é ela que liga despesas e orçamento. */
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type FinanceBudget = z.infer<typeof FinanceBudgetSchema>

/** Meses entre dois vencimentos: mensal, bimestral, trimestral, semestral e anual. */
export const RECURRING_MONTHS = [1, 2, 3, 6, 12] as const
export const RECURRING_STATUSES = ['active', 'paused', 'ended'] as const
export type RecurringStatus = (typeof RECURRING_STATUSES)[number]
export const RECURRING_REMINDER_MAX_DAYS = 30

/**
 * Despesa recorrente ou assinatura (ADR-167), em users/{uid}/recurringExpenses. Só avisa: o lançamento
 * depende de confirmação e nenhum pagamento é feito.
 */
export const RecurringExpenseDraftSchema = TransactionDraftSchema.pick({
  amountCents: true,
  category: true,
  description: true,
}).extend({
  everyMonths: z.union(RECURRING_MONTHS.map((months) => z.literal(months))),
  nextDue: CivilDateSchema,
  reminderDays: z
    .number('Informe de quantos dias antes quer ser avisado')
    .int('Use dias inteiros')
    .min(0, 'Use 0 dias ou mais')
    .max(RECURRING_REMINDER_MAX_DAYS, `Use até ${RECURRING_REMINDER_MAX_DAYS} dias`),
})
export type RecurringExpenseDraft = z.output<typeof RecurringExpenseDraftSchema>

export const RecurringExpenseSchema = PersonalRecordBaseSchema.extend({
  ...RecurringExpenseDraftSchema.shape,
  /** Dia escolhido: o vencimento do dia 31 cai no fim de fevereiro e volta ao 31 em março. */
  dueDay: z.number().int().min(1).max(31),
  status: z.enum(RECURRING_STATUSES),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type RecurringExpense = z.infer<typeof RecurringExpenseSchema>
