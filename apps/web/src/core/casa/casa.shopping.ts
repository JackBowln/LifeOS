import {
  CASA_DEFAULT_LIST_ID,
  CASA_DEFAULT_LIST_NAME,
  type CasaShoppingItem,
  type CasaShoppingList,
} from '@lifeos/contracts'

/** Item sem lista é da lista fixa: assim os que já existiam continuam valendo sem migração. */
export const listIdOf = (item: Pick<CasaShoppingItem, 'listId'>): string =>
  item.listId ?? CASA_DEFAULT_LIST_ID

export interface ShoppingListView {
  id: string
  name: string
}

/** Listas à vista: a fixa primeiro, com ou sem documento, e as outras por ordem de criação. */
export function visibleLists(records: readonly CasaShoppingList[]): ShoppingListView[] {
  const fixed = records.find(({ id }) => id === CASA_DEFAULT_LIST_ID)
  return [
    { id: CASA_DEFAULT_LIST_ID, name: fixed?.name ?? CASA_DEFAULT_LIST_NAME },
    ...records
      .filter(({ id, state }) => id !== CASA_DEFAULT_LIST_ID && state === 'active')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(({ id, name }) => ({ id, name })),
  ]
}

/** Itens de uma lista: o que falta primeiro, o comprado no fim. */
export function itemsOfList(
  shopping: readonly CasaShoppingItem[],
  listId: string,
): CasaShoppingItem[] {
  const rank = (item: CasaShoppingItem) => (item.state === 'bought' ? 1 : 0)
  return shopping
    .filter((item) => item.state !== 'removed' && listIdOf(item) === listId)
    .sort((a, b) => rank(a) - rank(b) || a.createdAt.localeCompare(b.createdAt))
}

export function boughtText(items: readonly CasaShoppingItem[]): string {
  const bought = items.filter(({ state }) => state === 'bought').length
  return `${bought} de ${items.length} comprados`
}

type ItemText = Pick<CasaShoppingItem, 'name' | 'qty'>
const itemText = ({ name, qty }: ItemText) => (qty ? `${name} (${qty})` : name)

export const itemsText = (items: readonly ItemText[]): string => items.map(itemText).join(', ')

/** A lista continua como foi conferida? Entrada, saída, marca, nome ou quantidade contam. */
export function sameItems(a: readonly CasaShoppingItem[], b: readonly CasaShoppingItem[]): boolean {
  const view = (items: readonly CasaShoppingItem[]) =>
    JSON.stringify(items.map(({ id, name, qty, state }) => [id, name, qty, state]))
  return view(a) === view(b)
}

/** Texto para enviar por outro app: só o nome da lista, os itens e as quantidades. */
export function shareText(
  name: string,
  items: readonly Pick<CasaShoppingItem, 'name' | 'qty' | 'state'>[],
): string {
  const block = (title: string, state: CasaShoppingItem['state']) => {
    const lines = items.filter((item) => item.state === state).map((item) => `• ${itemText(item)}`)
    return lines.length ? [[`${title}:`, ...lines].join('\n')] : []
  }
  return [name, ...block('Falta comprar', 'to_buy'), ...block('Já comprado', 'bought')].join('\n\n')
}

/**
 * Endereço que abre o WhatsApp com a lista escrita, para a pessoa escolher a conversa e enviar. Usa a
 * marcação do próprio WhatsApp: *negrito*, ~riscado~ e "- " para tópicos.
 */
export function whatsappUrl(
  name: string,
  items: readonly Pick<CasaShoppingItem, 'name' | 'qty' | 'state'>[],
): string {
  const block = (title: string, state: CasaShoppingItem['state'], mark = '') => {
    const lines = items
      .filter((item) => item.state === state)
      .map((item) => `- ${mark}${itemText(item)}${mark}`)
    return lines.length ? [[`*${title}*`, ...lines].join('\n')] : []
  }
  const text = [
    `*${name}*`,
    ...block('Falta comprar', 'to_buy'),
    ...block('Já comprado', 'bought', '~'),
  ].join('\n\n')
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** Até quando o link vale, no fuso do aparelho de quem lê. */
export const linkUntil = (expiresAt: string): string =>
  `até ${new Date(expiresAt).toLocaleString('pt-BR', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })}`
