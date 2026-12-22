import {
  CASA_MAX_CENTS,
  CASA_MAX_PART,
  CASA_PART_SCALE,
  type CasaExtras,
  type CasaPayers,
  type CasaPurchase,
  type CasaPurchaseItem,
  type CasaSimpleSplit,
  type CasaSplit,
} from '@lifeos/contracts'
import { centsToAmountText, parseAmountToCents } from '@/core/finance/finance.logic'

export type SimpleMethod = CasaSimpleSplit['method']

export const METHOD_LABEL: Record<SimpleMethod, string> = {
  equal: 'Igual para todos',
  percentage: 'Percentual',
  fixed: 'Valor fixo por pessoa',
  quantity: 'Por quantidade',
  weight: 'Por peso',
  combo: 'Valor fixo e o resto por partes',
}

/** Campos de divisão, em texto como a pessoa digita. */
export interface SplitFields {
  method: SimpleMethod
  /** Percentual (método percentual) ou valor em dinheiro (fixo e misto), por pessoa. */
  weights: Record<string, string>
  /** Quantidade, peso ou partes, por pessoa. */
  parts: Record<string, string>
}

/** Linha editável do formulário de compra. */
export interface DraftItemRow {
  name: string
  price: string
  qty: string
  discount: string
  refund: boolean
  /** Usados só na divisão por item. Guarda quem fica de fora: quem entra depois já divide. */
  excluded: string[]
  split: SplitFields
}

export const emptySplit = (): SplitFields => ({ method: 'equal', weights: {}, parts: {} })
export const emptyRow = (): DraftItemRow => ({
  name: '',
  price: '',
  qty: '1',
  discount: '',
  refund: false,
  excluded: [],
  split: emptySplit(),
})

/** Porcentagem digitada ("33,33") vira pontos básicos inteiros (3333). */
function percentToBps(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'))
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null
}

/** Quantidade digitada ("1,5") vira milésimos inteiros (1500). Vazio é zero. */
function textToPart(text: string): number | null {
  const raw = text.trim()
  if (raw === '') return 0
  if (!/^\d+([.,]\d{1,3})?$/.test(raw)) return null
  const part = Math.round(Number(raw.replace(',', '.')) * CASA_PART_SCALE)
  return part <= CASA_MAX_PART ? part : null
}

const partToText = (part: number) => String(part / CASA_PART_SCALE).replace('.', ',')

/** Taxas e desconto da compra inteira, em texto como a pessoa digita. */
export interface ExtraFields {
  discount: string
  delivery: string
  bags: string
}
export const emptyExtras = (): ExtraFields => ({ discount: '', delivery: '', bags: '' })

const optionalCents = (text: string) => (text.trim() === '' ? 0 : parseAmountToCents(text))

/** Taxas e desconto; `undefined` quando não há nenhum, ou o problema a mostrar. */
export function readExtras(fields: ExtraFields): CasaExtras | undefined | string {
  const discountCents = optionalCents(fields.discount)
  if (discountCents === null) return 'Desconto geral inválido.'
  const deliveryCents = optionalCents(fields.delivery)
  if (deliveryCents === null) return 'Taxa de entrega inválida.'
  const bagCents = optionalCents(fields.bags)
  if (bagCents === null) return 'Valor das sacolas inválido.'
  if (discountCents + deliveryCents + bagCents === 0) return undefined
  return { discountCents, deliveryCents, bagCents }
}

export function extrasToFields(extras: CasaExtras | undefined): ExtraFields {
  const text = (cents = 0) => (cents ? centsToAmountText(cents) : '')
  return {
    discount: text(extras?.discountCents),
    delivery: text(extras?.deliveryCents),
    bags: text(extras?.bagCents),
  }
}

type Names = (personId: string) => string

/** Quem pagou e quanto, a partir do valor digitado por pessoa. Vazio é quem não pagou. */
export function readPayers(
  texts: Record<string, string>,
  ids: readonly string[],
  totalCents: number,
  nameOf: Names,
  money: (cents: number) => string,
): { payerId: string; payers?: CasaPayers } | string {
  const payers: CasaPayers = []
  for (const personId of ids) {
    const cents = optionalCents(texts[personId] ?? '')
    if (cents === null) return `Valor pago inválido para ${nameOf(personId)}.`
    if (cents > 0) payers.push({ personId, cents })
  }
  const paid = payers.reduce((sum, { cents }) => sum + cents, 0)
  const total = Math.abs(totalCents)
  if (paid !== total || !payers[0]) {
    return `Os pagamentos somam ${money(paid)}, e o total da compra é ${money(total)}.`
  }
  const payerId = payers[0].personId
  return payers.length > 1 ? { payerId, payers } : { payerId }
}

/** Itens preenchidos, com a linha de origem de cada um, ou o problema a mostrar. */
export function readItems(
  rows: readonly DraftItemRow[],
): { item: CasaPurchaseItem; row: DraftItemRow }[] | string {
  const read = []
  for (const row of rows) {
    const name = row.name.trim()
    if (!name) continue
    const unit = parseAmountToCents(row.price)
    if (unit === null) return `Preço inválido em "${name}".`
    const qty = (textToPart(row.qty) ?? 0) / CASA_PART_SCALE
    if (qty <= 0 || qty > 999) return `Quantidade inválida em "${name}".`
    const discountCents =
      row.refund || row.discount.trim() === '' ? 0 : parseAmountToCents(row.discount)
    if (discountCents === null) return `Desconto inválido em "${name}".`
    // `|| 0`: devolução de valor zero viraria −0.
    const unitCents = row.refund ? -unit || 0 : unit
    read.push({ item: { name, unitCents, qty, discountCents }, row })
  }
  return read.length ? read : 'Adicione pelo menos um item com nome e preço.'
}

/** Divisão digitada para estas pessoas, ou o problema a mostrar. */
export function readSplit(
  { method, weights, parts }: SplitFields,
  ids: readonly string[],
  nameOf: Names,
): CasaSimpleSplit | string {
  if (method === 'equal') return { method }
  const collect = (
    values: Record<string, string>,
    parse: (text: string) => number | null,
    problem: string,
  ): Record<string, number> | string => {
    const result: Record<string, number> = {}
    for (const id of ids) {
      const value = parse(values[id] ?? '')
      if (value === null) return `${problem} para ${nameOf(id)}.`
      result[id] = value
    }
    return result
  }

  if (method === 'percentage') {
    const bps = collect(weights, percentToBps, 'Percentual inválido')
    return typeof bps === 'string' ? bps : { method, bps }
  }
  if (method === 'fixed') {
    const cents = collect(weights, parseAmountToCents, 'Valor inválido')
    return typeof cents === 'string' ? cents : { method, cents }
  }
  const read = collect(parts, textToPart, method === 'weight' ? 'Peso inválido' : 'Número inválido')
  if (typeof read === 'string') return read
  if (method !== 'combo') return { method, parts: read }
  // No misto, quem não tem valor fixo deixa o campo vazio.
  const cents = collect(weights, optionalCents, 'Valor inválido')
  return typeof cents === 'string' ? cents : { method, cents, parts: read }
}

/** Divisão item a item: cada linha com as pessoas e a forma dela. */
export function readItemSplits(
  rows: readonly DraftItemRow[],
  participantIds: readonly string[],
  nameOf: Names,
): CasaSplit | string {
  const items = []
  for (const row of rows) {
    const ids = participantIds.filter((id) => !row.excluded.includes(id))
    const where = `Em "${row.name.trim()}": `
    if (ids.length === 0) return `${where}escolha pelo menos uma pessoa.`
    const split = readSplit(row.split, ids, nameOf)
    if (typeof split === 'string') return where + split
    items.push({ participantIds: ids, split })
  }
  return { method: 'items', items }
}

function splitToFields(split: CasaSimpleSplit): SplitFields {
  const text = (values: Record<string, number>, write: (value: number) => string) =>
    Object.fromEntries(Object.entries(values).map(([id, value]) => [id, write(value)]))
  return {
    method: split.method,
    weights:
      split.method === 'percentage'
        ? text(split.bps, (bps) => String(bps / 100).replace('.', ','))
        : 'cents' in split
          ? text(split.cents, centsToAmountText)
          : {},
    parts: 'parts' in split ? text(split.parts, partToText) : {},
  }
}

/** Compra gravada de volta ao formulário, para editar. */
export function purchaseToFields({ items, participantIds, split }: CasaPurchase): {
  method: SimpleMethod | 'items'
  split: SplitFields
  items: DraftItemRow[]
} {
  return {
    method: split.method,
    split: split.method === 'items' ? emptySplit() : splitToFields(split),
    items: items.map((item, index) => {
      const own = split.method === 'items' ? split.items[index] : undefined
      return {
        name: item.name,
        price: centsToAmountText(Math.abs(item.unitCents)),
        qty: String(item.qty).replace('.', ','),
        discount: item.discountCents ? centsToAmountText(item.discountCents) : '',
        refund: item.unitCents < 0,
        excluded: own ? participantIds.filter((id) => !own.participantIds.includes(id)) : [],
        split: own ? splitToFields(own.split) : emptySplit(),
      }
    }),
  }
}

/** Valor do acerto: vazio paga tudo; menor é pagamento parcial. */
export function settlementCents(text: string, owedCents: number): number | null {
  if (text.trim() === '') return owedCents
  const cents = parseAmountToCents(text)
  return cents !== null && cents > 0 && cents <= Math.min(owedCents, CASA_MAX_CENTS) ? cents : null
}
