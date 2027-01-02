import { z } from 'zod'
import { CivilDateSchema, CurrencyCodeSchema, SCHEMA_VERSION, UtcInstantSchema } from './primitives'
import { EmailSchema, UidSchema, WorkspaceIdSchema } from './spaces'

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

/** Lista que existe em todo espaço, mesmo sem documento: nela ficam os itens sem `listId` (LIFE-120). */
export const CASA_DEFAULT_LIST_ID = 'compras'
export const CASA_DEFAULT_LIST_NAME = 'Compras'
export const CASA_MAX_LISTS = 20
/** Itens de uma lista concluídos de uma vez: cabem numa transação do Firestore. */
export const CASA_MAX_LIST_PURCHASE = 200

export const CasaShoppingListSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  name: z.string().trim().min(1).max(60),
  state: z.enum(['active', 'removed']),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  updatedBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  version: z.number().int().nonnegative(),
})
export type CasaShoppingList = z.infer<typeof CasaShoppingListSchema>

export const CASA_SHOPPING_STATES = ['to_buy', 'bought', 'removed'] as const
export const CasaShoppingItemSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  name: z.string().trim().min(1).max(120),
  qty: z.string().max(40),
  state: z.enum(CASA_SHOPPING_STATES),
  /** Ausente nos itens da lista fixa. */
  listId: WorkspaceIdSchema.optional(),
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
  /** Opcionais (LIFE-80): produtos antigos não têm os campos. */
  expiryDate: CivilDateSchema.nullable().optional(),
  category: z.string().trim().min(1).max(60).nullable().optional(),
  brand: z.string().trim().min(1).max(60).nullable().optional(),
  /** Pessoa da Casa a quem o produto pertence. Sem dono, é de todos. */
  personId: WorkspaceIdSchema.nullable().optional(),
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
 * Marca de que uma compra já entrou no estoque, ou de que um dia do cardápio já saiu dele. O id é o
 * da compra ou o de `menuStockEntryId` e só pode ser criado uma vez, no mesmo lote das quantidades:
 * dois aparelhos não somam nem descontam duas vezes.
 */
export const CasaStockEntrySchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  createdAt: UtcInstantSchema,
})
export type CasaStockEntry = z.infer<typeof CasaStockEntrySchema>

export const CASA_WEEKDAYS = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
] as const

/** Os sete dias da semana que começa em `weekStart`. */
export function menuDates(weekStart: string): string[] {
  const start = Date.parse(`${weekStart}T00:00:00Z`)
  return CASA_WEEKDAYS.map((_day, index) =>
    new Date(start + index * 86_400_000).toISOString().slice(0, 10),
  )
}

/** Marca do dia (0 é segunda-feira) em `casaStockEntries`; as regras conferem este formato. */
export const menuStockEntryId = (weekStart: string, day: number): string =>
  `cardapio_${weekStart}_${day}`

/** Uma semana é identificada pela segunda-feira. */
export const CasaWeekSchema = CivilDateSchema.refine(
  (date) => new Date(`${date}T00:00:00Z`).getUTCDay() === 1,
  'A semana começa na segunda-feira',
)

/** Cardápio de uma semana (ADR-101). O id é a segunda-feira: não há dois para a mesma semana. */
export const CasaMenuSchema = z.object({
  id: CasaWeekSchema,
  workspaceId: WorkspaceIdSchema,
  /** De segunda a domingo. Dia sem prato fica vazio. */
  days: z
    .array(z.object({ dish: z.string().max(120), note: z.string().max(200) }))
    .length(CASA_WEEKDAYS.length),
  /** Um por linha: "Batata: 2 kg". */
  ingredients: z.string().max(4000),
  /** Preparações que podem ser adiantadas, uma por linha. */
  prep: z.string().max(2000),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  updatedBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  version: z.number().int().nonnegative(),
})
export type CasaMenu = z.infer<typeof CasaMenuSchema>

/** Pessoas sem conta que recebem o cardápio de um espaço, entre convidadas e confirmadas. */
export const CASA_MENU_GUESTS_MAX = 20

/**
 * casaMenuGuests/{token}, só do servidor (ADR-171). O id é o token do link, que vai em cada e-mail.
 * `left` fica guardado para a pessoa não ser convidada de novo.
 */
export const CasaMenuGuestSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  email: EmailSchema,
  state: z.enum(['invited', 'confirmed', 'left']),
  invitedAt: UtcInstantSchema,
  answeredAt: UtcInstantSchema.nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type CasaMenuGuest = z.infer<typeof CasaMenuGuestSchema>
export type CasaMenuGuestView = Pick<CasaMenuGuest, 'email' | 'state'>

/** Sem `add` nem `remove`, só lista. */
export const ManageMenuGuestsInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  add: EmailSchema.optional(),
  remove: EmailSchema.optional(),
})
export type ManageMenuGuestsInput = z.infer<typeof ManageMenuGuestsInputSchema>

export const ChooseMenuEmailInputSchema = z.object({
  token: z.string().regex(/^[\w-]{1,200}$/),
  /** Ausente: só pergunta a situação. */
  receive: z.boolean().optional(),
})
export type ChooseMenuEmailInput = z.infer<typeof ChooseMenuEmailInputSchema>

export const CASA_AGREEMENT_MAX_VERSIONS = 50
const AgreementTextSchema = z.string().trim().min(1).max(2000)

/** Acordo da casa (ADR-102). Só as contas em `participantUids` conseguem ler, por regra do banco. */
export const CasaAgreementSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  text: AgreementTextSchema,
  /** Desde quando vale. */
  date: CivilDateSchema,
  participantUids: z
    .array(UidSchema)
    .min(1)
    .max(CASA_MAX_PARTICIPANTS)
    .refine((uids) => new Set(uids).size === uids.length, 'Participante repetido'),
  active: z.boolean(),
  /** Versões anteriores, da mais antiga para a mais nova. As regras impedem reescrever. */
  history: z
    .array(z.object({ text: AgreementTextSchema, date: CivilDateSchema }))
    .max(CASA_AGREEMENT_MAX_VERSIONS),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  updatedBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  version: z.number().int().nonnegative(),
})
export type CasaAgreement = z.infer<typeof CasaAgreementSchema>

export const SendMenuInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  weekStart: CasaWeekSchema,
  /** Repetir o mesmo id não envia de novo. */
  requestId: WorkspaceIdSchema,
})
export type SendMenuInput = z.infer<typeof SendMenuInputSchema>

/** Envios de cardápio por espaço em 24 horas. */
export const CASA_MENU_SENDS_PER_DAY = 5

/** Envio de cardápio por e-mail, escrito só pelo servidor. Não guarda endereços. */
export const CasaMenuSendSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  weekStart: CasaWeekSchema,
  recipients: z.number().int().positive(),
  sentBy: UidSchema,
  requestedAt: UtcInstantSchema,
  /** Nulo enquanto o serviço de e-mail não confirma. */
  sentAt: UtcInstantSchema.nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type CasaMenuSend = z.infer<typeof CasaMenuSendSchema>

export const CASA_CATEGORIES = [
  'groceries',
  'cleaning',
  'bills',
  'rent',
  'home',
  'meals',
  'transport',
  'health',
  'leisure',
  'other',
] as const
export type CasaCategory = (typeof CASA_CATEGORIES)[number]

/** Limite de gasto por mês numa categoria e moeda (ADR-103). O id impede dois para o mesmo par. */
export const CasaBudgetSchema = z
  .object({
    id: WorkspaceIdSchema,
    workspaceId: WorkspaceIdSchema,
    category: z.enum(CASA_CATEGORIES),
    currency: CurrencyCodeSchema,
    cents: z.number().int().min(1).max(CASA_MAX_CENTS),
    active: z.boolean(),
    schemaVersion: z.literal(SCHEMA_VERSION),
    createdBy: z.string().min(1),
    updatedBy: z.string().min(1),
    createdAt: UtcInstantSchema,
    updatedAt: UtcInstantSchema,
    version: z.number().int().nonnegative(),
  })
  .refine(({ id, currency, category }) => id === casaBudgetId(currency, category), 'Id inválido')
export type CasaBudget = z.infer<typeof CasaBudgetSchema>

export function casaBudgetId(currency: string, category: CasaCategory): string {
  return `${currency}-${category}`
}

/** Partes em milésimos inteiros (1,5 = 1500), para não usar ponto flutuante. */
export const CASA_PART_SCALE = 1000
export const CASA_MAX_PART = CASA_MAX_QTY * CASA_PART_SCALE
const PartsSchema = z.record(z.string(), z.number().int().nonnegative().max(CASA_MAX_PART))
/** Valor por pessoa em centavos, sempre positivo: numa devolução, o sinal vem do total. */
const FixedCentsSchema = z.record(z.string(), z.number().int().nonnegative().max(CASA_MAX_CENTS))

const simpleSplits = [
  z.object({ method: z.literal('equal') }),
  z.object({
    method: z.literal('percentage'),
    /** Pontos básicos por pessoa; a soma tem que ser exatamente CASA_BPS_TOTAL. */
    bps: z.record(z.string(), z.number().int().nonnegative().max(CASA_BPS_TOTAL)),
  }),
  z.object({
    method: z.literal('fixed'),
    /** Valor fixo por pessoa, em centavos; a soma tem que ser exatamente o total. */
    cents: FixedCentsSchema,
  }),
  // Quantidade e peso têm a mesma conta; o nome guarda o que a pessoa mediu.
  z.object({ method: z.literal('quantity'), parts: PartsSchema }),
  z.object({ method: z.literal('weight'), parts: PartsSchema }),
  /** Cada pessoa paga o valor fixo dela, e o que sobra é dividido pelas partes. */
  z.object({ method: z.literal('combo'), cents: FixedCentsSchema, parts: PartsSchema }),
] as const

/** Divisão de um valor só: da compra inteira ou de um item. */
export const CasaSimpleSplitSchema = z.discriminatedUnion('method', simpleSplits)
export type CasaSimpleSplit = z.infer<typeof CasaSimpleSplitSchema>

/** Como o valor da compra é dividido entre os participantes (ADR-099). */
export const CasaSplitSchema = z.discriminatedUnion('method', [
  ...simpleSplits,
  z.object({
    method: z.literal('items'),
    /** Uma divisão para cada item da compra, na mesma ordem. */
    items: z
      .array(
        z.object({
          participantIds: z.array(WorkspaceIdSchema).min(1).max(CASA_MAX_PARTICIPANTS),
          split: CasaSimpleSplitSchema,
        }),
      )
      .min(1)
      .max(CASA_MAX_ITEMS),
  }),
])
export type CasaSplit = z.infer<typeof CasaSplitSchema>

export const CasaPurchaseItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  /** Negativo numa devolução: quem pagou recebeu o dinheiro de volta. */
  unitCents: z.number().int().min(-CASA_MAX_CENTS).max(CASA_MAX_CENTS),
  /** Até três casas decimais: 0,35 kg é 0.35. */
  qty: z
    .number()
    .min(0.001)
    .max(999)
    .refine((qty) => Math.round(qty * 1000) / 1000 === qty, 'Casas decimais demais'),
  discountCents: z.number().int().min(0).max(CASA_MAX_CENTS),
})
export type CasaPurchaseItem = z.infer<typeof CasaPurchaseItemSchema>

/** Valores da compra inteira, fora dos itens. */
export const CasaExtrasSchema = z.object({
  discountCents: z.number().int().min(0).max(CASA_MAX_CENTS),
  deliveryCents: z.number().int().min(0).max(CASA_MAX_CENTS),
  bagCents: z.number().int().min(0).max(CASA_MAX_CENTS),
})
export type CasaExtras = z.infer<typeof CasaExtrasSchema>

/** Quanto cada um pagou, só quando foi mais de uma pessoa. O primeiro é o `payerId`. */
export const CasaPayersSchema = z
  .array(
    z.object({ personId: WorkspaceIdSchema, cents: z.number().int().min(1).max(CASA_MAX_CENTS) }),
  )
  .min(2)
  .max(CASA_MAX_PARTICIPANTS)
  .refine(
    (payers) => new Set(payers.map(({ personId }) => personId)).size === payers.length,
    'Pagador repetido',
  )
export type CasaPayers = z.infer<typeof CasaPayersSchema>

/** Link para ver e marcar uma lista sem conta (ADR-154). O id do documento é o SHA-256 do token. */
export const CASA_LINK_DAYS = 7
export const CasaListLinkSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  listId: WorkspaceIdSchema,
  createdBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  expiresAt: UtcInstantSchema,
  revokedAt: UtcInstantSchema.nullable(),
})
export type CasaListLink = z.infer<typeof CasaListLinkSchema>

export const CasaListInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  listId: WorkspaceIdSchema,
})
export type CasaListInput = z.infer<typeof CasaListInputSchema>

export interface CreatedCasaListLink {
  token: string
  expiresAt: string
}
/** Nulo: nenhum link funciona agora. */
export interface CasaListLinkStatus {
  expiresAt: string | null
}

/** O formato do token não é conferido aqui: um token torto recebe a mesma resposta que um vencido. */
export const ReadSharedListInputSchema = z.object({ token: z.string().max(200) })
export const MarkSharedItemInputSchema = ReadSharedListInputSchema.extend({
  itemId: WorkspaceIdSchema,
  bought: z.boolean(),
})
export type MarkSharedItemInput = z.infer<typeof MarkSharedItemInputSchema>

/** Tudo o que quem abre o link recebe. */
export interface CasaSharedList {
  name: string
  expiresAt: string
  items: { id: string; name: string; qty: string; bought: boolean }[]
}

/** Pedido de gravação de compra. O servidor recalcula o total e a divisão. */
export const SavePurchaseInputSchema = z
  .object({
    workspaceId: WorkspaceIdSchema,
    /** Id escolhido pelo cliente: reenviar o mesmo pedido não cria outra despesa. */
    purchaseId: WorkspaceIdSchema,
    date: CivilDateSchema,
    description: z.string().trim().min(1).max(120),
    category: z.enum(CASA_CATEGORIES).optional(),
    currency: CurrencyCodeSchema,
    items: z.array(CasaPurchaseItemSchema).min(1).max(CASA_MAX_ITEMS),
    extras: CasaExtrasSchema.optional(),
    payerId: WorkspaceIdSchema,
    payers: CasaPayersSchema.optional(),
    participantIds: z
      .array(WorkspaceIdSchema)
      .min(1)
      .max(CASA_MAX_PARTICIPANTS)
      .refine((ids) => new Set(ids).size === ids.length, 'Participante repetido'),
    /** Casal ou grupo escolhido. O servidor confere se os participantes são os membros ativos dele. */
    groupId: WorkspaceIdSchema.optional(),
    split: CasaSplitSchema,
    /** Só na edição: versão que estava aberta. Se a compra mudou depois dela, nada é gravado. */
    baseVersion: z.number().int().nonnegative().optional(),
    /** Só ao concluir uma lista de compras: ela e os itens comprados, que saem dela (LIFE-121). */
    listId: WorkspaceIdSchema.optional(),
    shoppingItemIds: z
      .array(WorkspaceIdSchema)
      .min(1)
      .max(CASA_MAX_LIST_PURCHASE)
      .refine((ids) => new Set(ids).size === ids.length, 'Item repetido')
      .optional(),
  })
  .refine(
    ({ listId, shoppingItemIds, baseVersion }) =>
      (listId === undefined) === (shoppingItemIds === undefined) &&
      (listId === undefined || baseVersion === undefined),
    'A lista vai com os itens comprados, e só numa compra nova',
  )
export type SavePurchaseInput = z.infer<typeof SavePurchaseInputSchema>

export const DeletePurchaseInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  purchaseId: WorkspaceIdSchema,
  baseVersion: z.number().int().nonnegative(),
})
export type DeletePurchaseInput = z.infer<typeof DeletePurchaseInputSchema>

export const CasaPurchaseSchema = z.object({
  id: WorkspaceIdSchema,
  workspaceId: WorkspaceIdSchema,
  date: CivilDateSchema,
  description: z.string().min(1).max(120),
  /** Ausente nas compras sem categoria. */
  category: z.enum(CASA_CATEGORIES).optional(),
  currency: CurrencyCodeSchema,
  items: z.array(CasaPurchaseItemSchema).min(1).max(CASA_MAX_ITEMS),
  totalCents: z.number().int().min(-CASA_MAX_CENTS).max(CASA_MAX_CENTS),
  extras: CasaExtrasSchema.optional(),
  payerId: WorkspaceIdSchema,
  payers: CasaPayersSchema.optional(),
  participantIds: z.array(WorkspaceIdSchema).min(1).max(CASA_MAX_PARTICIPANTS),
  groupId: WorkspaceIdSchema.optional(),
  split: CasaSplitSchema,
  /** Parte de cada participante em centavos. A soma é exatamente totalCents. */
  shares: z.record(z.string(), z.number().int().min(-CASA_MAX_CENTS).max(CASA_MAX_CENTS)),
  /** Nomes do que saiu da lista de compras. Escritos pelo servidor, e só nas compras feitas por ela. */
  listItems: z
    .array(CasaShoppingItemSchema.pick({ name: true, qty: true }))
    .max(CASA_MAX_LIST_PURCHASE)
    .optional(),
  schemaVersion: z.literal(SCHEMA_VERSION),
  createdBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  /** Ausentes até a primeira edição. */
  version: z.number().int().positive().optional(),
  updatedBy: z.string().min(1).optional(),
  updatedAt: UtcInstantSchema.optional(),
  /** Excluída: o registro fica, mas sai da tela e dos saldos. */
  deletedAt: UtcInstantSchema.optional(),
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
  constructor(
    readonly code:
      | 'casa.split_mismatch'
      | 'casa.item_invalid'
      | 'casa.total_invalid'
      | 'casa.extras_invalid'
      | 'casa.payers_mismatch',
  ) {
    super(code)
    this.name = 'CasaMoneyError'
  }
}

/** Valor de um item: preço × quantidade − desconto. Negativo numa devolução. */
export function itemTotalCents(item: Omit<CasaPurchaseItem, 'name'>): number {
  // Meio centavo sobe, com o mesmo resultado na compra e na devolução.
  const milli = Math.abs(item.unitCents) * Math.round(item.qty * 1000)
  const gross = Math.round(milli / 1000) * (item.unitCents < 0 ? -1 : 1) || 0
  if (item.discountCents > Math.max(gross, 0)) throw new CasaMoneyError('casa.item_invalid')
  return gross - item.discountCents
}

/** Total da compra: itens, mais taxas, menos desconto. Negativo quando as devoluções passam das compras. */
export function purchaseTotalCents(
  items: readonly CasaPurchaseItem[],
  extras?: CasaExtras,
): number {
  let total = 0
  let bought = 0
  for (const item of items) {
    const cents = itemTotalCents(item)
    total += cents
    bought += Math.max(cents, 0)
    if (Math.abs(total) > CASA_MAX_CENTS) throw new CasaMoneyError('casa.total_invalid')
  }
  const net = extrasCents(extras)
  if (extras && (extras.discountCents > bought || (net !== 0 && bought === 0))) {
    throw new CasaMoneyError('casa.extras_invalid')
  }
  if (Math.abs(total + net) > CASA_MAX_CENTS) throw new CasaMoneyError('casa.total_invalid')
  return total + net
}

function extrasCents(extras?: CasaExtras): number {
  return extras ? extras.deliveryCents + extras.bagCents - extras.discountCents : 0
}

/** Valor de cada item já com a parte dele nas taxas e no desconto, na proporção do preço. */
export function itemsWithExtras(
  items: readonly CasaPurchaseItem[],
  extras?: CasaExtras,
): { totalCents: number; extraCents: number }[] {
  purchaseTotalCents(items, extras)
  const totals = items.map(itemTotalCents)
  const net = extrasCents(extras)
  if (net === 0) return totals.map((totalCents) => ({ totalCents, extraCents: 0 }))
  const ids = items.map((_, index) => String(index))
  const parts = Object.fromEntries(totals.map((cents, index) => [index, Math.max(cents, 0)]))
  const shares = splitAmount(net, ids, { method: 'weight', parts })
  return totals.map((cents, index) => {
    const extraCents = shares[index]?.cents ?? 0
    return { totalCents: cents + extraCents, extraCents }
  })
}

/** Confere se o que foi pago fecha com o total. Numa devolução, é o que cada um recebeu. */
export function checkPayers(
  { payerId, payers }: Pick<SavePurchaseInput, 'payerId' | 'payers'>,
  totalCents: number,
): void {
  if (!payers) return
  const paid = payers.reduce((sum, { cents }) => sum + cents, 0)
  if (paid !== Math.abs(totalCents) || payers[0]?.personId !== payerId) {
    throw new CasaMoneyError('casa.payers_mismatch')
  }
}

/** A conta de uma pessoa: cents = fixedCents + (poolCents × part ÷ partTotal, sem fração) + roundingCents. */
export interface CasaSharePart {
  cents: number
  fixedCents: number
  /** Valor dividido por partes; zero quando tudo é fixo. */
  poolCents: number
  part: number
  partTotal: number
  roundingCents: number
}

/**
 * Divide um valor com arredondamento determinístico: o que sobra em centavos vai para os primeiros
 * participantes que têm parte, na ordem da lista. 10,00 entre três dá 3,34 + 3,33 + 3,33.
 * É a única conta de divisão: o que a tela explica é o que foi gravado.
 */
export function splitAmount(
  totalCents: number,
  ids: readonly string[],
  split: CasaSimpleSplit,
): Record<string, CasaSharePart> {
  const mismatch = () => new CasaMoneyError('casa.split_mismatch')
  if (ids.length === 0 || new Set(ids).size !== ids.length) throw mismatch()
  const read = (values: Record<string, number>): number[] => {
    if (!sameKeys(Object.keys(values), ids)) throw mismatch()
    return ids.map((id) => values[id] ?? 0)
  }
  const sum = (values: readonly number[]) => values.reduce((acc, value) => acc + value, 0)

  const none = ids.map(() => 0)
  let fixed = none
  let parts = none
  if (split.method === 'equal') parts = ids.map(() => 1)
  else if (split.method === 'percentage') parts = read(split.bps)
  else if (split.method === 'fixed') fixed = read(split.cents)
  else {
    parts = read(split.parts)
    if (split.method === 'combo') fixed = read(split.cents)
  }

  const partTotal = sum(parts)
  if (split.method === 'percentage' && partTotal !== CASA_BPS_TOTAL) throw mismatch()
  const pool = Math.abs(totalCents) - sum(fixed)
  if (pool < 0 || (pool > 0 && partTotal === 0)) throw mismatch()
  if (partTotal === 0 && (split.method === 'quantity' || split.method === 'weight')) {
    throw mismatch()
  }

  // BigInt: centavos × milésimos passa do inteiro seguro.
  const floors = parts.map((part) =>
    pool === 0 ? 0 : Number((BigInt(pool) * BigInt(part)) / BigInt(partTotal)),
  )
  let left = pool - sum(floors)
  const signed = (cents: number) => (totalCents < 0 && cents !== 0 ? -cents : cents)
  return Object.fromEntries(
    ids.map((id, index) => {
      const part = parts[index] ?? 0
      const extra = left > 0 && part > 0 ? 1 : 0
      left -= extra
      const fixedCents = fixed[index] ?? 0
      return [
        id,
        {
          cents: signed(fixedCents + (floors[index] ?? 0) + extra),
          fixedCents: signed(fixedCents),
          poolCents: signed(pool),
          part,
          partTotal,
          roundingCents: signed(extra),
        },
      ]
    }),
  )
}

/** Uma linha da conta: a compra inteira (item nulo) ou um item, quando a divisão é por item. */
export interface CasaPurchaseLine {
  item: CasaPurchaseItem | null
  totalCents: number
  /** Taxas e desconto que já estão em totalCents; só na divisão por item. */
  extraCents: number
  split: CasaSimpleSplit
  parts: Record<string, CasaSharePart>
}

type Divisible = Pick<SavePurchaseInput, 'items' | 'extras' | 'participantIds' | 'split'>

/** Como o valor de cada pessoa é formado, linha a linha. */
export function purchaseLines({
  items,
  extras,
  participantIds,
  split,
}: Divisible): CasaPurchaseLine[] {
  const totalCents = purchaseTotalCents(items, extras)
  if (split.method !== 'items') {
    return [
      {
        item: null,
        totalCents,
        extraCents: 0,
        split,
        parts: splitAmount(totalCents, participantIds, split),
      },
    ]
  }
  const everyone = new Set(participantIds)
  if (
    split.items.length !== items.length ||
    everyone.size !== participantIds.length ||
    split.items.some((entry) => entry.participantIds.some((id) => !everyone.has(id)))
  ) {
    throw new CasaMoneyError('casa.split_mismatch')
  }
  const totals = itemsWithExtras(items, extras)
  return items.map((item, index) => {
    const entry = split.items[index]!
    const { totalCents: cents, extraCents } = totals[index]!
    return {
      item,
      totalCents: cents,
      extraCents,
      split: entry.split,
      parts: splitAmount(cents, entry.participantIds, entry.split),
    }
  })
}

/** Parte de cada participante em centavos. A soma é exatamente o total da compra. */
export function purchaseShares(purchase: Divisible): Record<string, number> {
  const shares = Object.fromEntries(purchase.participantIds.map((id) => [id, 0]))
  for (const { parts } of purchaseLines(purchase)) {
    for (const [id, { cents }] of Object.entries(parts)) shares[id] = (shares[id] ?? 0) + cents
  }
  return shares
}

function sameKeys(keys: readonly string[], ids: readonly string[]): boolean {
  if (keys.length !== ids.length) return false
  const set = new Set(ids)
  return keys.every((key) => set.has(key))
}

/** Saldo por moeda e por pessoa: positivo = a receber, negativo = a pagar. Soma zero em cada moeda. */
export type CasaBalances = Record<string, Record<string, number>>

export function computeBalances(
  purchases: readonly Pick<
    CasaPurchase,
    'currency' | 'payerId' | 'payers' | 'totalCents' | 'shares'
  >[],
  settlements: readonly Pick<CasaSettlement, 'currency' | 'fromId' | 'toId' | 'cents'>[],
): CasaBalances {
  const balances: CasaBalances = {}
  const bump = (currency: string, personId: string, cents: number) => {
    const byPerson = (balances[currency] ??= {})
    byPerson[personId] = (byPerson[personId] ?? 0) + cents
  }
  for (const purchase of purchases) {
    if (purchase.payers) {
      const sign = purchase.totalCents < 0 ? -1 : 1
      for (const { personId, cents } of purchase.payers) {
        bump(purchase.currency, personId, sign * cents)
      }
    } else bump(purchase.currency, purchase.payerId, purchase.totalCents)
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
