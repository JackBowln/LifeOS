import {
  CASA_MAX_QTY,
  searchKeyOf,
  type CasaLocation,
  type CasaProduct,
  type CasaPurchaseItem,
  type CasaUnit,
} from '@lifeos/contracts'
import { dueDetail } from '@/core/organization/organization.logic'

export const UNIT_LABEL: Record<CasaUnit, string> = {
  un: 'un.',
  kg: 'kg',
  g: 'g',
  l: 'L',
  ml: 'ml',
}
export const LOCATION_LABEL: Record<CasaLocation, string> = {
  pantry: 'Despensa',
  fridge: 'Geladeira',
  freezer: 'Congelador',
  cleaning: 'Limpeza',
  other: 'Outro lugar',
}

export type ProductFields = Pick<
  CasaProduct,
  | 'name'
  | 'unit'
  | 'qty'
  | 'minQty'
  | 'location'
  | 'active'
  | 'expiryDate'
  | 'category'
  | 'brand'
  | 'personId'
>
export interface ProductChange {
  current: CasaProduct | null
  fields: ProductFields
}

/** Todos os campos da pessoa: toda mudança parte daqui, para não perder o que não está na tela. */
export function fieldsOf(product: CasaProduct): ProductFields {
  const { name, unit, qty, minQty, location, active } = product
  const { expiryDate = null, category = null, brand = null, personId = null } = product
  return { name, unit, qty, minQty, location, active, expiryDate, category, brand, personId }
}

/** Dias antes da validade em que o estoque avisa. */
export const EXPIRY_WARNING_DAYS = 7

/** "Vence em 3 dias", ou nulo. O que acabou não precisa ser usado logo. */
export function expiryWarning(product: CasaProduct, today: string): string | null {
  if (product.qty === 0) return null
  return dueDetail(
    { expiryDate: product.expiryDate ?? null, reminderDays: EXPIRY_WARNING_DAYS },
    today,
  )
}

/** Somar três vezes 0,1 tem que dar 0,3. */
export const roundQty = (value: number): number => Math.round(value * 1000) / 1000

/** "1,5" vira 1.5. Nulo se não for quantidade; "1.000" é ambíguo (mil ou um?) e também é recusado. */
export function parseQty(text: string): number | null {
  const clean = text.trim()
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(clean) || /^[1-9]\d*\.\d{3}$/.test(clean)) return null
  const value = Number(clean.replace(',', '.'))
  return value <= CASA_MAX_QTY ? value : null
}

export const qtyText = (value: number): string => String(value).replace('.', ',')

/** Produto com o mesmo nome, sem diferenciar acento, maiúscula ou espaço repetido. */
export function findProduct(products: readonly CasaProduct[], name: string): CasaProduct | null {
  const key = searchKeyOf(name)
  return products.find((product) => searchKeyOf(product.name) === key) ?? null
}

// ---------- Texto digitado ou ditado ----------

export interface SpokenItem {
  name: string
  /** Nulo quando a quantidade não foi dita. */
  qty: number | null
  unit: CasaUnit
  /** Falso: aparece na revisão desmarcado. */
  include?: boolean
}

const NUMBER_WORDS: Record<string, number> = {
  meio: 0.5,
  meia: 0.5,
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  três: 3,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
}
const UNIT_WORDS: [RegExp, CasaUnit, number][] = [
  [/^(?:kg|kgs|quilos?|quilogramas?)$/, 'kg', 1],
  [/^(?:g|gramas?)$/, 'g', 1],
  [/^(?:l|lt|litros?)$/, 'l', 1],
  [/^(?:ml|mililitros?)$/, 'ml', 1],
  [/^d[uú]zias?$/, 'un', 12],
  [/^(?:un|unid|unidades?|pacotes?|caixas?|latas?|garrafas?|sacos?|potes?|frascos?)$/, 'un', 1],
]

const NUMBER = `(?:\\d+(?:[.,]\\d+)?|${Object.keys(NUMBER_WORDS).join('|')})`
/** Vírgula entre dígitos é decimal. Um número no meio começa outro item: a fala não traz vírgulas. */
const ITEM_START = new RegExp(
  `(?:[;\\n]|,(?!\\d)|(?<!\\d),)+|\\s+(?:e\\s+)?(?=${NUMBER}(?:\\s|kg|g|l|ml)(?!\\s*(?:por cento|%)))`,
  'iu',
)
const ONLY_NUMBER = new RegExp(`^${NUMBER}$`, 'iu')
const HALF = /\s+e\s+mei[oa](?=\s|$)/iu

/** "dois quilos de batata, leite" vira itens com quantidade e unidade. É rascunho para revisão. */
export function parseStockText(text: string): SpokenItem[] {
  // "dois e meio quilos" é um número só: marca o meio antes de separar por número.
  const joined = text.replace(
    new RegExp(`(^|[\\s,;])(${NUMBER})${HALF.source}`, 'giu'),
    (_all, before: string, number: string) => `${before}${qtyText(toNumber(number) + 0.5)}`,
  )
  const items: SpokenItem[] = []
  for (const part of joined.split(ITEM_START)) {
    const words = part
      .replace(/^\s*(\d+(?:[.,]\d+)?)(kg|g|l|ml)(?=\s|$)/i, '$1 $2')
      .trim()
      .replace(/\.$/, '')
      .split(/\s+/)
      .filter(Boolean)
    if (words.length === 0) continue

    let qty: number | null = null
    let unit: CasaUnit = 'un'
    if (ONLY_NUMBER.test(words[0]!)) {
      const number = words.shift()!
      const known = UNIT_WORDS.find(([pattern]) => pattern.test(words[0]?.toLowerCase() ?? ''))
      if (known) {
        words.shift()
        unit = known[1]
      }
      const value = NUMBER_WORDS[number.toLowerCase()] ?? parseQty(number)
      qty = value === null ? null : roundQty(value * (known?.[2] ?? 1))
      if (words.length > 1 && /^d[eoa]s?$/i.test(words[0]!)) words.shift()
    }
    if (words.length > 0) {
      items.push({ name: words.join(' ').slice(0, 120), qty, unit })
      continue
    }
    // Só a quantidade: "arroz 5 kg" traz o nome antes dela.
    const previous = items.at(-1)
    if (previous?.qty === null) Object.assign(previous, { qty, unit })
  }
  return items
}

function toNumber(text: string): number {
  return NUMBER_WORDS[text.toLowerCase()] ?? Number(text.replace(',', '.'))
}

// ---------- Revisão: nada muda no estoque antes de confirmar ----------

/** `add`: soma ao que há (compra). `set`: substitui pelo total que a pessoa vê (contagem). `take`: desconta (prato feito). */
export type StockMode = 'add' | 'set' | 'take'

export interface StockRow {
  include: boolean
  name: string
  qty: string
  unit: CasaUnit
  location: CasaLocation
}

const FACTOR: Record<CasaUnit, { base: string; size: number }> = {
  un: { base: 'un', size: 1 },
  g: { base: 'g', size: 1 },
  kg: { base: 'g', size: 1000 },
  ml: { base: 'ml', size: 1 },
  l: { base: 'ml', size: 1000 },
}

/** Nulo quando não há conversão (por exemplo, unidades para quilos). */
export function convertQty(qty: number, from: CasaUnit, to: CasaUnit): number | null {
  if (FACTOR[from].base !== FACTOR[to].base) return null
  return roundQty((qty * FACTOR[from].size) / FACTOR[to].size)
}

/** Linhas para revisar. Quantidade que não dá para afirmar fica vazia, para a pessoa preencher. */
export function stockRows(
  items: readonly SpokenItem[],
  products: readonly CasaProduct[],
): StockRow[] {
  return items.map((item) => {
    const product = findProduct(products, item.name)
    const unit = product?.unit ?? item.unit
    const qty = item.qty === null ? null : convertQty(item.qty, item.unit, unit)
    return {
      include: item.include ?? true,
      name: product?.name ?? item.name,
      qty: qty === null ? '' : qtyText(qty),
      unit,
      location: product?.location ?? 'pantry',
    }
  })
}

/** Itens da compra, com nomes iguais somados. A compra conta unidades; peso e volume ficam vazios. */
export function purchaseToItems(items: readonly CasaPurchaseItem[]): SpokenItem[] {
  const byName = new Map<string, SpokenItem>()
  for (const { name, qty, unitCents } of items) {
    // Devolução sai da casa, não entra no estoque.
    if (unitCents < 0) continue
    const key = searchKeyOf(name)
    const seen = byName.get(key)
    if (seen) seen.qty = roundQty((seen.qty ?? 0) + qty)
    else byName.set(key, { name, qty, unit: 'un' })
  }
  return [...byName.values()]
}

/** Alterações a gravar, ou o problema a mostrar. */
export function stockChanges(
  rows: readonly StockRow[],
  products: readonly CasaProduct[],
  mode: StockMode,
): ProductChange[] | string {
  const chosen = rows.filter((row) => row.include)
  if (chosen.length === 0) return 'Marque pelo menos um item.'
  const seen = new Set<string>()
  const changes: ProductChange[] = []
  for (const row of chosen) {
    const name = row.name.trim()
    if (!name) return 'Há um item marcado sem nome.'
    if (seen.has(searchKeyOf(name)))
      return `"${name}" aparece duas vezes. Junte ou desmarque um deles.`
    seen.add(searchKeyOf(name))
    const current = findProduct(products, name)
    const unit = current?.unit ?? row.unit
    const typed = parseQty(row.qty)
    if (typed === null) return `Informe a quantidade de "${name}", em ${UNIT_LABEL[unit]}`
    if (mode === 'take') {
      if (!current?.active) return `"${name}" não está no estoque. Corrija o nome ou desmarque.`
      if (typed > current.qty)
        return `Há só ${qtyText(current.qty)} ${UNIT_LABEL[unit]} de "${name}" no estoque.`
    }
    const now = current?.qty ?? 0
    const qty = { add: roundQty(now + typed), take: roundQty(now - typed), set: typed }[mode]
    if (qty > CASA_MAX_QTY) return `A quantidade de "${name}" é alta demais.`
    changes.push({
      current,
      fields: current
        ? { ...fieldsOf(current), qty, active: true }
        : { name, unit, qty, minQty: null, location: row.location, active: true },
    })
  }
  return changes
}
