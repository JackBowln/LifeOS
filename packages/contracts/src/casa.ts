import { z } from 'zod'
import { CivilDateSchema, CurrencyCodeSchema, SCHEMA_VERSION, UtcInstantSchema } from './primitives'
import { UidSchema, WorkspaceIdSchema } from './spaces'

/**
 * Módulo Casa (Casa 6 migrada para o LifeOS). Dados ficam no espaço compartilhado.
 * Dinheiro: centavos inteiros, moeda por lançamento, nunca convertido. Ver docs/CASA_PARIDADE.md.
 */

export const CASA_MAX_CENTS = 1_000_000_000
export const CASA_MAX_PARTICIPANTS = 20
export const CASA_MAX_ITEMS = 50

/** Base de percentual: 10000 = 100%, em pontos básicos, para não usar ponto flutuante. */
export const CASA_BPS_TOTAL = 10_000

export const CasaPersonSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  name: z.string().trim().min(1).max(60),
  active: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  updatedBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  version: z.number().int().nonnegative(),
})
export type CasaPerson = z.infer<typeof CasaPersonSchema>

/**
 * Vínculo de uma pessoa da Casa com uma conta (ADR-089). Escrito só pelo servidor, no máximo um por
 * pessoa e um por conta em cada espaço. Compras e acertos usam a pessoa, nunca a conta.
 */
export const CasaPersonLinkSchema = z.object({
  personId: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  uid: UidSchema,
  linkedAt: UtcInstantSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type CasaPersonLink = z.infer<typeof CasaPersonLinkSchema>

export const CasaPersonLinkInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  personId: WorkspaceIdSchema,
})
export type CasaPersonLinkInput = z.infer<typeof CasaPersonLinkInputSchema>

export const CASA_GROUP_KINDS = ['couple', 'group'] as const
export type CasaGroupKind = (typeof CASA_GROUP_KINDS)[number]
/** Mínimo de membros por tipo, como na Casa 6. */
export const CASA_MIN_MEMBERS: Record<CasaGroupKind, number> = { couple: 2, group: 1 }

/** Casal ou grupo de pessoas da Casa: atalho para dividir uma compra só entre os membros (ADR-096). */
export const CasaGroupSchema = z
  .object({
    id: WorkspaceIdSchema,
    workspaceId: WorkspaceIdSchema,
    name: z.string().trim().min(1).max(60),
    kind: z.enum(CASA_GROUP_KINDS),
    memberIds: z
      .array(WorkspaceIdSchema)
      .min(1)
      .max(CASA_MAX_PARTICIPANTS)
      .refine((ids) => new Set(ids).size === ids.length, 'Membro repetido'),
    active: z.boolean(),
    schemaVersion: z.literal(SCHEMA_VERSION),
    createdBy: z.string().min(1),
    updatedBy: z.string().min(1),
    createdAt: UtcInstantSchema,
    updatedAt: UtcInstantSchema,
    version: z.number().int().nonnegative(),
  })
  .refine((group) => group.memberIds.length >= CASA_MIN_MEMBERS[group.kind], 'Membros de menos')
export type CasaGroup = z.infer<typeof CasaGroupSchema>

export const CASA_SHOPPING_STATES = ['to_buy', 'bought', 'removed'] as const
export const CasaShoppingItemSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  name: z.string().trim().min(1).max(120),
  qty: z.string().max(40),
  state: z.enum(CASA_SHOPPING_STATES),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  updatedBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  version: z.number().int().nonnegative(),
})
export type CasaShoppingItem = z.infer<typeof CasaShoppingItemSchema>

export const CASA_UNITS = ['un', 'kg', 'g', 'l', 'ml'] as const
export type CasaUnit = (typeof CASA_UNITS)[number]
export const CASA_LOCATIONS = ['pantry', 'fridge', 'freezer', 'cleaning', 'other'] as const
export type CasaLocation = (typeof CASA_LOCATIONS)[number]
export const CASA_MAX_QTY = 1_000_000
const CasaQtySchema = z.number().min(0).max(CASA_MAX_QTY)

/** Produto da Casa com a quantidade em estoque (ADR-097). Quantidade com até três casas decimais. */
export const CasaProductSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  name: z.string().trim().min(1).max(120),
  unit: z.enum(CASA_UNITS),
  qty: CasaQtySchema,
  /** Abaixo disso a tela avisa. Nulo: sem aviso. */
  minQty: CasaQtySchema.nullable(),
  location: z.enum(CASA_LOCATIONS),
  active: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  updatedBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  version: z.number().int().nonnegative(),
})
export type CasaProduct = z.infer<typeof CasaProductSchema>

/**
 * Marca de que uma compra já entrou no estoque. O id é o da compra e só pode ser criado uma vez, no
 * mesmo lote das quantidades: dois aparelhos não somam a mesma compra.
 */
export const CasaStockEntrySchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  createdAt: UtcInstantSchema,
})
export type CasaStockEntry = z.infer<typeof CasaStockEntrySchema>

/** Como o valor da compra é dividido entre os participantes. */
export const CasaSplitSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('equal') }),
  z.object({
    method: z.literal('percentage'),
    /** Pontos básicos por pessoa; a soma tem que ser exatamente CASA_BPS_TOTAL. */
    bps: z.record(z.string(), z.number().int().nonnegative().max(CASA_BPS_TOTAL)),
  }),
  z.object({
    method: z.literal('fixed'),
    /** Valor fixo por pessoa, em centavos; a soma tem que ser exatamente o total. */
    cents: z.record(z.string(), z.number().int().nonnegative().max(CASA_MAX_CENTS)),
  }),
])
export type CasaSplit = z.infer<typeof CasaSplitSchema>

export const CasaPurchaseItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  unitCents: z.number().int().min(0).max(CASA_MAX_CENTS),
  qty: z.number().int().min(1).max(999),
  discountCents: z.number().int().min(0).max(CASA_MAX_CENTS),
})
export type CasaPurchaseItem = z.infer<typeof CasaPurchaseItemSchema>

/** Pedido de gravação de compra. O servidor recalcula o total e a divisão. */
export const SavePurchaseInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  /** Id escolhido pelo cliente: reenviar o mesmo pedido não cria outra despesa. */
  purchaseId: WorkspaceIdSchema,
  date: CivilDateSchema,
  description: z.string().trim().min(1).max(120),
  currency: CurrencyCodeSchema,
  items: z.array(CasaPurchaseItemSchema).min(1).max(CASA_MAX_ITEMS),
  payerId: WorkspaceIdSchema,
  participantIds: z
    .array(WorkspaceIdSchema)
    .min(1)
    .max(CASA_MAX_PARTICIPANTS)
    .refine((ids) => new Set(ids).size === ids.length, 'Participante repetido'),
  /** Casal ou grupo escolhido. O servidor confere se os participantes são os membros ativos dele. */
  groupId: WorkspaceIdSchema.optional(),
  split: CasaSplitSchema,
})
export type SavePurchaseInput = z.infer<typeof SavePurchaseInputSchema>

export const CasaPurchaseSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  date: CivilDateSchema,
  description: z.string().min(1).max(120),
  currency: CurrencyCodeSchema,
  items: z.array(CasaPurchaseItemSchema).min(1).max(CASA_MAX_ITEMS),
  totalCents: z.number().int().min(0).max(CASA_MAX_CENTS),
  payerId: WorkspaceIdSchema,
  participantIds: z.array(WorkspaceIdSchema).min(1).max(CASA_MAX_PARTICIPANTS),
  groupId: WorkspaceIdSchema.optional(),
  split: CasaSplitSchema,
  /** Parte de cada participante em centavos. A soma é exatamente totalCents. */
  shares: z.record(z.string(), z.number().int().nonnegative().max(CASA_MAX_CENTS)),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  createdAt: UtcInstantSchema,
})
export type CasaPurchase = z.infer<typeof CasaPurchaseSchema>

/** Pedido de acerto: uma pessoa paga a outra. Não é despesa. */
export const SaveSettlementInputSchema = z
  .object({
    workspaceId: WorkspaceIdSchema,
    settlementId: WorkspaceIdSchema,
    date: CivilDateSchema,
    currency: CurrencyCodeSchema,
    fromId: WorkspaceIdSchema,
    toId: WorkspaceIdSchema,
    cents: z.number().int().min(1).max(CASA_MAX_CENTS),
  })
  .refine((value) => value.fromId !== value.toId, 'Quem paga e quem recebe são a mesma pessoa')
export type SaveSettlementInput = z.infer<typeof SaveSettlementInputSchema>

export const CasaSettlementSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  date: CivilDateSchema,
  currency: CurrencyCodeSchema,
  fromId: WorkspaceIdSchema,
  toId: WorkspaceIdSchema,
  cents: z.number().int().min(1).max(CASA_MAX_CENTS),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  createdAt: UtcInstantSchema,
})
export type CasaSettlement = z.infer<typeof CasaSettlementSchema>

/** Erro de cálculo com código estável (o servidor converte em mensagem em PT-BR). */
export class CasaMoneyError extends Error {
  constructor(readonly code: 'casa.split_mismatch' | 'casa.item_invalid' | 'casa.total_invalid') {
    super(code)
    this.name = 'CasaMoneyError'
  }
}

/** Total da compra: soma de (preço unitário × quantidade − desconto) de cada item. */
export function purchaseTotalCents(items: readonly CasaPurchaseItem[]): number {
  let total = 0
  for (const item of items) {
    const gross = item.unitCents * item.qty
    if (item.discountCents > gross) throw new CasaMoneyError('casa.item_invalid')
    total += gross - item.discountCents
  }
  if (total > CASA_MAX_CENTS) throw new CasaMoneyError('casa.total_invalid')
  return total
}

/**
 * Divide o total entre os participantes, com arredondamento determinístico: o que sobra em
 * centavos vai para os primeiros participantes, na ordem da lista. 10,00 entre três pessoas
 * dá 3,34 + 3,33 + 3,33.
 */
export function allocateShares(
  totalCents: number,
  participantIds: readonly string[],
  split: CasaSplit,
): Record<string, number> {
  const ids = [...participantIds]
  if (ids.length === 0 || new Set(ids).size !== ids.length) {
    throw new CasaMoneyError('casa.split_mismatch')
  }
  const shares: Record<string, number> = {}

  if (split.method === 'equal') {
    const base = Math.floor(totalCents / ids.length)
    const remainder = totalCents - base * ids.length
    ids.forEach((id, index) => {
      shares[id] = base + (index < remainder ? 1 : 0)
    })
    return shares
  }

  const weights = split.method === 'percentage' ? split.bps : split.cents
  if (!sameKeys(Object.keys(weights), ids)) throw new CasaMoneyError('casa.split_mismatch')

  if (split.method === 'percentage') {
    const bps = Object.values(split.bps).reduce((acc, value) => acc + value, 0)
    if (bps !== CASA_BPS_TOTAL) throw new CasaMoneyError('casa.split_mismatch')
    let assigned = 0
    for (const id of ids) {
      shares[id] = Math.floor((totalCents * (split.bps[id] ?? 0)) / CASA_BPS_TOTAL)
      assigned += shares[id] ?? 0
    }
    distributeRemainder(shares, ids, totalCents - assigned)
    return shares
  }

  let sum = 0
  for (const id of ids) {
    shares[id] = split.cents[id] ?? 0
    sum += shares[id] ?? 0
  }
  if (sum !== totalCents) throw new CasaMoneyError('casa.split_mismatch')
  return shares
}

function sameKeys(keys: readonly string[], ids: readonly string[]): boolean {
  if (keys.length !== ids.length) return false
  const set = new Set(ids)
  return keys.every((key) => set.has(key))
}

function distributeRemainder(shares: Record<string, number>, ids: string[], remainder: number) {
  ids.forEach((id, index) => {
    if (index < remainder) shares[id] = (shares[id] ?? 0) + 1
  })
}

/** Saldo por moeda e por pessoa: positivo = a receber, negativo = a pagar. Soma zero em cada moeda. */
export type CasaBalances = Record<string, Record<string, number>>

export function computeBalances(
  purchases: readonly Pick<CasaPurchase, 'currency' | 'payerId' | 'totalCents' | 'shares'>[],
  settlements: readonly Pick<CasaSettlement, 'currency' | 'fromId' | 'toId' | 'cents'>[],
): CasaBalances {
  const balances: CasaBalances = {}
  const bump = (currency: string, personId: string, cents: number) => {
    const byPerson = (balances[currency] ??= {})
    byPerson[personId] = (byPerson[personId] ?? 0) + cents
  }
  for (const purchase of purchases) {
    bump(purchase.currency, purchase.payerId, purchase.totalCents)
    for (const [personId, share] of Object.entries(purchase.shares)) {
      bump(purchase.currency, personId, -share)
    }
  }
  for (const settlement of settlements) {
    bump(settlement.currency, settlement.fromId, settlement.cents)
    bump(settlement.currency, settlement.toId, -settlement.cents)
  }
  return balances
}

export interface CasaTransfer {
  fromId: string
  toId: string
  cents: number
}

/** Sugere o menor número de pagamentos que zera os saldos de uma moeda (guloso, determinístico). */
export function suggestTransfers(balances: Record<string, number>): CasaTransfer[] {
  const creditors = Object.entries(balances)
    .filter(([, cents]) => cents > 0)
    .map(([id, cents]) => ({ id, cents }))
  const debtors = Object.entries(balances)
    .filter(([, cents]) => cents < 0)
    .map(([id, cents]) => ({ id, cents: -cents }))
  const byAmount = (a: { id: string; cents: number }, b: { id: string; cents: number }) =>
    b.cents - a.cents || a.id.localeCompare(b.id)
  creditors.sort(byAmount)
  debtors.sort(byAmount)

  const transfers: CasaTransfer[] = []
  let c = 0
  let d = 0
  while (c < creditors.length && d < debtors.length) {
    const creditor = creditors[c]!
    const debtor = debtors[d]!
    const cents = Math.min(creditor.cents, debtor.cents)
    transfers.push({ fromId: debtor.id, toId: creditor.id, cents })
    creditor.cents -= cents
    debtor.cents -= cents
    if (creditor.cents === 0) c += 1
    if (debtor.cents === 0) d += 1
  }
  return transfers
}
