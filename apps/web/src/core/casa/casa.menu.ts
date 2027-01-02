import {
  CASA_MAX_ITEMS,
  CASA_WEEKDAYS,
  menuDates,
  searchKeyOf,
  type CasaMenu,
  type CasaProduct,
  type CasaShoppingItem,
} from '@lifeos/contracts'
import { addDaysTo } from '@/core/work/work.logic'
import { listIdOf } from './casa.shopping'
import { UNIT_LABEL, findProduct, parseStockText, qtyText, type SpokenItem } from './casa.stock'

export type MenuFields = Pick<CasaMenu, 'days' | 'ingredients' | 'prep'>

export interface MenuItem {
  name: string
  qty: string
}

export interface MenuListRow extends MenuItem {
  /** Já está na lista, a comprar: não entra de novo. */
  onList: boolean
  /** Quanto há no estoque, para decidir se precisa comprar. */
  stock: string | null
}

/** Segunda-feira da semana de uma data. */
export function mondayOf(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDaysTo(date, -((weekday + 6) % 7))
}

const dayFormat = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' })
  return (date: string) => format.format(new Date(`${date}T00:00:00Z`))
}
export const shortDay = dayFormat({ day: '2-digit', month: '2-digit' })
const longDay = dayFormat({ day: 'numeric', month: 'short', year: 'numeric' })

export function weekLabel(weekStart: string): string {
  return `${shortDay(weekStart)} a ${longDay(menuDates(weekStart)[6]!)}`
}

export function menuFields(menu: CasaMenu | null): MenuFields {
  return {
    days: CASA_WEEKDAYS.map((_day, index) => ({
      dish: menu?.days[index]?.dish ?? '',
      note: menu?.days[index]?.note ?? '',
    })),
    ingredients: menu?.ingredients ?? '',
    prep: menu?.prep ?? '',
  }
}

export function isEmptyMenu({ days, ingredients, prep }: MenuFields): boolean {
  return ![...days.flatMap(({ dish, note }) => [dish, note]), ingredients, prep].some((text) =>
    text.trim(),
  )
}

/** "Batata: 2 kg" por linha. Nomes repetidos viram um item só. Texto quando algo não cabe na lista. */
export function readIngredients(text: string): MenuItem[] | string {
  const byKey = new Map<string, MenuItem>()
  for (const line of text.split('\n')) {
    const [, rawName = '', rawQty = ''] = /^\s*(?:[-*•]\s*)?([^:]*):?(.*)$/.exec(line) ?? []
    const name = rawName.trim()
    const qty = rawQty.trim()
    if (!name) {
      if (qty) return `Falta o nome do ingrediente em "${line.trim()}".`
      continue
    }
    const seen = byKey.get(searchKeyOf(name))
    const item = {
      name: seen?.name ?? name,
      qty: [seen?.qty, qty].filter(Boolean).join(' + '),
    }
    if (item.name.length > 120) return 'Um ingrediente tem nome com mais de 120 letras.'
    if (item.qty.length > 40) return `A quantidade de ${item.name} passa de 40 letras.`
    byKey.set(searchKeyOf(name), item)
  }
  if (byKey.size > CASA_MAX_ITEMS) return `Use até ${CASA_MAX_ITEMS} ingredientes por semana.`
  return [...byKey.values()]
}

/**
 * Rascunho da baixa de um prato feito: os ingredientes da semana que estão no estoque. Vem marcado o
 * que o nome do prato cita. A quantidade do cardápio é da semana inteira, então só é sugerida quando
 * nenhum outro prato cita o ingrediente.
 */
export function dishItems(
  { days, ingredients }: MenuFields,
  day: number,
  products: readonly CasaProduct[],
): SpokenItem[] {
  const items = readIngredients(ingredients)
  if (typeof items === 'string') return []
  const stocked = products.filter((product) => product.active && product.qty > 0)
  return items.flatMap(({ name, qty }) => {
    if (!findProduct(stocked, name)) return []
    const cites = days.map(({ dish }) => searchKeyOf(dish).includes(searchKeyOf(name)))
    const include = cites[day] ?? false
    const alone = include && cites.filter(Boolean).length === 1
    const read = qty.includes('+') ? [] : parseStockText(`${qty} ${name}`)
    const [amount] = read.length === 1 ? read : []
    return [{ name, qty: (alone && amount?.qty) || null, unit: amount?.unit ?? 'un', include }]
  })
}

const isOpen = (item: CasaShoppingItem): boolean => item.state === 'to_buy'

export function menuListRows(
  items: readonly MenuItem[],
  shopping: readonly CasaShoppingItem[],
  products: readonly CasaProduct[],
  listId: string,
): MenuListRow[] {
  const listed = new Set(
    shopping
      .filter((item) => isOpen(item) && listIdOf(item) === listId)
      .map((item) => searchKeyOf(item.name)),
  )
  return items.map((item) => {
    const product = findProduct(
      products.filter(({ active }) => active),
      item.name,
    )
    return {
      ...item,
      onList: listed.has(searchKeyOf(item.name)),
      stock: product && `${qtyText(product.qty)} ${UNIT_LABEL[product.unit]}`,
    }
  })
}

/**
 * Itens com id fixo por semana e nome: se dois aparelhos confirmam juntos, o segundo lote é
 * recusado pelas regras em vez de duplicar. Quem já está na lista fica de fora.
 */
export function menuListEntries(
  weekStart: string,
  items: readonly MenuItem[],
  shopping: readonly CasaShoppingItem[],
  listId: string,
): { id: string; current: CasaShoppingItem | null; item: MenuItem }[] {
  const byId = new Map(shopping.map((entry) => [entry.id, entry]))
  const used = new Set<string>()
  return menuListRows(items, shopping, [], listId)
    .filter((row) => !row.onList)
    .map(({ name, qty }) => {
      const key = searchKeyOf(name)
      const base = `cardapio-${weekStart}-${key.replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`
      let id = base
      // Nomes diferentes podem dar o mesmo id, e o mesmo item pode estar em outra lista: nenhum pode
      // ocupar o lugar do outro.
      const taken = () => {
        const entry = byId.get(id)
        if (used.has(id)) return true
        if (!entry) return false
        const elsewhere = entry.state !== 'removed' && listIdOf(entry) !== listId
        return elsewhere || searchKeyOf(entry.name) !== key
      }
      for (let n = 2; taken(); n += 1) id = `${base}-${n}`
      used.add(id)
      return { id, current: byId.get(id) ?? null, item: { name, qty } }
    })
}
