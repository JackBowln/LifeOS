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
