import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  CASA_DEFAULT_LIST_ID,
  casaBudgetId,
  computeBalances,
  suggestTransfers,
  type CasaAgreement,
  type CasaBudget,
  type CasaGroup,
  type CasaMenu,
  type CasaMenuSend,
  type CasaPerson,
  type CasaPersonLink,
  type CasaProduct,
  type CasaPurchase,
  type CasaSettlement,
  type CasaShoppingItem,
  type CasaShoppingList,
  type CasaStockEntry,
  type ReadReceiptInput,
  type ReceiptDraft,
  type SavePurchaseInput,
  type SaveSettlementInput,
} from '@lifeos/contracts'
import {
  CASA_COLLECTIONS,
  casaSchemas,
  changeShopping,
  createShopping,
  deletePurchaseCall,
  linkOwnPersonCall,
  readReceiptCall,
  savePurchaseCall,
  saveSettlementCall,
  sendMenuCall,
  subscribeCasa,
  subscribeShopping,
  unlinkPersonCall,
  writeCasaProducts,
  writeCasaRecord,
  writeCasaShopping,
} from './casa.repo'
import { menuListEntries, type MenuFields, type MenuItem } from './casa.menu'
import { visibleLists } from './casa.shopping'
import type { ProductChange } from './casa.stock'

type Subscription = () => void

/** Estado da Casa do espaço ativo. Dinheiro só muda pelo servidor; pessoas e lista são gravadas daqui. */
export const useCasaStore = defineStore('casa', () => {
  const workspaceId = ref<string | null>(null)
  const people = ref<CasaPerson[]>([])
  /** Vínculos pessoa -> conta. Nulo enquanto não se sabe: a tela não oferece vincular. */
  const links = ref<CasaPersonLink[] | null>(null)
  /** Casais e grupos. Nulo enquanto não se sabe: a tela não oferece dividir por eles. */
  const groups = ref<CasaGroup[] | null>(null)
  /** Produtos e marcas de entrada no estoque. Nulos enquanto não se sabe. */
  const products = ref<CasaProduct[] | null>(null)
  const stockEntries = ref<CasaStockEntry[] | null>(null)
  /** Cardápios e envios por e-mail. Nulos enquanto não se sabe. */
  const menus = ref<CasaMenu[] | null>(null)
  const menuSends = ref<CasaMenuSend[] | null>(null)
  /** Acordos de que esta conta participa. Nulo enquanto não se sabe. */
  const agreements = ref<CasaAgreement[] | null>(null)
  /** Limites de gasto por categoria. Nulo enquanto não se sabe. */
  const budgets = ref<CasaBudget[] | null>(null)
  const shopping = ref<CasaShoppingItem[]>([])
  /** Listas de compras com nome. Nulo enquanto não se sabe: a tela só mostra a lista fixa. */
  const shoppingLists = ref<CasaShoppingList[] | null>(null)
  const purchases = ref<CasaPurchase[]>([])
  const settlements = ref<CasaSettlement[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const invalidCount = ref(0)
  let subscriptions: Subscription[] = []

  const activePeople = computed(() =>
    people.value
      .filter((person) => person.active)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  )
  const peopleById = computed(() => new Map(people.value.map((person) => [person.id, person])))
  const lists = computed(() => visibleLists(shoppingLists.value ?? []))
  const balances = computed(() => computeBalances(purchases.value, settlements.value))
  const suggested = computed(() => {
    const result: Record<string, ReturnType<typeof suggestTransfers>> = {}
    for (const [currency, byPerson] of Object.entries(balances.value)) {
      result[currency] = suggestTransfers(byPerson)
    }
    return result
  })

  function start(id: string, uid: string): void {
    stop()
    workspaceId.value = id
    loading.value = true
    error.value = null
    // Por nome: a fila de envio repete a leitura da lista, e contar vezes acabaria a carga cedo.
    const pending = new Set(['people', 'shopping', 'lists', 'purchases', 'settlements'])
    const done = (source: string) => {
      pending.delete(source)
      if (pending.size === 0) loading.value = false
    }
    const fail = (message: string) => {
      error.value = message
      loading.value = false
    }
    subscriptions = [
      // Vínculos, grupos, estoque, cardápio, acordos e orçamentos ficam fora da contagem de carga: sem eles, o resto da Casa funciona igual.
      subscribeCasa(id, CASA_COLLECTIONS.links, casaSchemas.links, {
        onData: (items) => {
          links.value = items
        },
        onError: () => {
          links.value = null
        },
      }),
      subscribeCasa(id, CASA_COLLECTIONS.groups, casaSchemas.groups, {
        onData: (items) => {
          groups.value = items
        },
        onError: () => {
          groups.value = null
        },
      }),
      subscribeCasa(id, CASA_COLLECTIONS.products, casaSchemas.products, {
        onData: (items) => {
          products.value = items
        },
        onError: () => {
          products.value = null
        },
      }),
      subscribeCasa(id, CASA_COLLECTIONS.stockEntries, casaSchemas.stockEntries, {
        onData: (items) => {
          stockEntries.value = items
        },
        onError: () => {
          stockEntries.value = null
        },
      }),
      subscribeCasa(id, CASA_COLLECTIONS.menus, casaSchemas.menus, {
        onData: (items) => {
          menus.value = items
        },
        onError: () => {
          menus.value = null
        },
      }),
      subscribeCasa(id, CASA_COLLECTIONS.menuSends, casaSchemas.menuSends, {
        onData: (items) => {
          menuSends.value = items
        },
        onError: () => {
          menuSends.value = null
        },
      }),
      subscribeCasa(
        id,
        CASA_COLLECTIONS.agreements,
        casaSchemas.agreements,
        {
          onData: (items) => {
            agreements.value = items
          },
          onError: () => {
            agreements.value = null
          },
        },
        uid,
      ),
      subscribeCasa(id, CASA_COLLECTIONS.budgets, casaSchemas.budgets, {
        onData: (items) => {
          budgets.value = items
        },
        onError: () => {
          budgets.value = null
        },
      }),
      subscribeCasa(id, CASA_COLLECTIONS.people, casaSchemas.people, {
        onData: (items, invalid) => {
          people.value = items
          invalidCount.value = invalid
          done('people')
        },
        onError: fail,
      }),
      // Sem as listas com nome, os itens da lista fixa continuam funcionando.
      subscribeShopping(id, CASA_COLLECTIONS.shoppingLists, casaSchemas.shoppingLists, {
        onData: (items) => {
          shoppingLists.value = items
          done('lists')
        },
        onError: () => {
          shoppingLists.value = null
          done('lists')
        },
      }),
      subscribeShopping(id, CASA_COLLECTIONS.shopping, casaSchemas.shopping, {
        onData: (items) => {
          shopping.value = items
          done('shopping')
        },
        onError: fail,
      }),
      subscribeCasa(id, CASA_COLLECTIONS.purchases, casaSchemas.purchases, {
        onData: (items) => {
          purchases.value = items.filter((purchase) => !purchase.deletedAt)
          done('purchases')
        },
        onError: fail,
      }),
      subscribeCasa(id, CASA_COLLECTIONS.settlements, casaSchemas.settlements, {
        onData: (items) => {
          settlements.value = items
          done('settlements')
        },
        onError: fail,
      }),
    ]
  }

  function stop(): void {
    subscriptions.forEach((unsubscribe) => unsubscribe())
    subscriptions = []
    workspaceId.value = null
    people.value = []
    links.value = null
    groups.value = null
    products.value = null
    stockEntries.value = null
    menus.value = null
    menuSends.value = null
    agreements.value = null
    budgets.value = null
    shopping.value = []
    shoppingLists.value = null
    purchases.value = []
    settlements.value = []
    error.value = null
  }

  function requireSpace(): string {
    if (!workspaceId.value) throw new Error('Nenhum espaço ativo.')
    return workspaceId.value
  }

  async function addPerson(name: string, uid: string): Promise<void> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    await writeCasaRecord(ws, CASA_COLLECTIONS.people, {
      id: crypto.randomUUID(),
      workspaceId: ws,
      name: name.trim(),
      active: true,
      schemaVersion: 1,
      createdBy: uid,
      updatedBy: uid,
      createdAt: now,
      updatedAt: now,
      version: 0,
    })
  }

  async function setPersonActive(person: CasaPerson, active: boolean, uid: string): Promise<void> {
    await writeCasaRecord(requireSpace(), CASA_COLLECTIONS.people, {
      ...person,
      active,
      updatedBy: uid,
      updatedAt: new Date().toISOString(),
      version: person.version + 1,
    })
  }

  /** Cria (sem `current`) ou altera um casal ou grupo. */
  async function saveGroup(
    current: CasaGroup | null,
    fields: Pick<CasaGroup, 'name' | 'kind' | 'memberIds' | 'active'>,
    uid: string,
  ): Promise<void> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    await writeCasaRecord(ws, CASA_COLLECTIONS.groups, {
      id: current?.id ?? crypto.randomUUID(),
      workspaceId: ws,
      ...fields,
      schemaVersion: 1,
      createdBy: current?.createdBy ?? uid,
      updatedBy: uid,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      version: current ? current.version + 1 : 0,
    })
  }

  /** Cria ou altera produtos. Com `purchaseId`, só funciona na primeira vez para aquela compra. */
  async function saveProducts(
    changes: ProductChange[],
    uid: string,
    purchaseId: string | null = null,
  ): Promise<void> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    const written = changes.map(({ current, fields }): CasaProduct => ({
      id: current?.id ?? crypto.randomUUID(),
      workspaceId: ws,
      ...fields,
      schemaVersion: 1,
      createdBy: current?.createdBy ?? uid,
      updatedBy: uid,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      version: current ? current.version + 1 : 0,
    }))
    // Mostra já: um segundo toque em "+1" precisa partir da versão nova, antes de o Firestore avisar.
    const ids = new Set(written.map((product) => product.id))
    const others = (products.value ?? []).filter((product) => !ids.has(product.id))
    products.value = [...others, ...written]
    try {
      await writeCasaProducts(
        ws,
        written,
        purchaseId
          ? { id: purchaseId, workspaceId: ws, schemaVersion: 1, createdBy: uid, createdAt: now }
          : null,
      )
    } catch (failure) {
      // Desfaz só o que ainda mostra esta escrita recusada; o que o servidor já corrigiu fica.
      const before = new Map(changes.map(({ current }, index) => [written[index], current]))
      products.value =
        products.value?.flatMap((product) => {
          const mine = written.find(
            (entry) => entry.id === product.id && entry.updatedAt === product.updatedAt,
          )
          return mine ? (before.get(mine) ?? []) : [product]
        }) ?? null
      throw failure
    }
  }

  function linkMe(person: CasaPerson): Promise<void> {
    return linkOwnPersonCall({ workspaceId: requireSpace(), personId: person.id })
  }

  function unlink(person: CasaPerson): Promise<void> {
    return unlinkPersonCall({ workspaceId: requireSpace(), personId: person.id })
  }

  function newRecord(uid: string, id: string = crypto.randomUUID()) {
    const now = new Date().toISOString()
    return {
      id,
      workspaceId: requireSpace(),
      schemaVersion: 1 as const,
      createdBy: uid,
      updatedBy: uid,
      createdAt: now,
      updatedAt: now,
      version: 0,
    }
  }

  function addShoppingItem(listId: string, name: string, qty: string, uid: string): void {
    createShopping(CASA_COLLECTIONS.shopping, {
      ...newRecord(uid),
      name: name.trim(),
      qty: qty.trim(),
      state: 'to_buy',
      ...(listId === CASA_DEFAULT_LIST_ID ? {} : { listId }),
    })
  }

  function setShoppingState(
    item: CasaShoppingItem,
    state: CasaShoppingItem['state'],
    uid: string,
  ): void {
    changeShopping(CASA_COLLECTIONS.shopping, item, { state }, uid)
  }

  /** Cria uma lista (sem `id`) ou troca o nome. Devolve o id. */
  function saveShoppingList(id: string | null, name: string, uid: string): string {
    const current = shoppingLists.value?.find((list) => list.id === id)
    if (current) {
      changeShopping(CASA_COLLECTIONS.shoppingLists, current, { name: name.trim() }, uid)
      return current.id
    }
    const list: CasaShoppingList = {
      ...newRecord(uid, id ?? undefined),
      name: name.trim(),
      state: 'active',
    }
    createShopping(CASA_COLLECTIONS.shoppingLists, list)
    return list.id
  }

  function setShoppingListState(
    list: CasaShoppingList,
    state: CasaShoppingList['state'],
    uid: string,
  ): void {
    changeShopping(CASA_COLLECTIONS.shoppingLists, list, { state }, uid)
  }

  /** Cria (sem `current`) ou altera o cardápio da semana. */
  async function saveMenu(
    current: CasaMenu | null,
    weekStart: string,
    fields: MenuFields,
    uid: string,
  ): Promise<CasaMenu> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    const menu: CasaMenu = {
      id: weekStart,
      workspaceId: ws,
      ...fields,
      schemaVersion: 1,
      createdBy: current?.createdBy ?? uid,
      updatedBy: uid,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      version: current ? current.version + 1 : 0,
    }
    await writeCasaRecord(ws, CASA_COLLECTIONS.menus, menu)
    return menu
  }

  /** Cria (sem `current`) ou altera um acordo. Mudar texto ou data guarda a versão anterior. */
  async function saveAgreement(
    current: CasaAgreement | null,
    fields: Pick<CasaAgreement, 'text' | 'date' | 'participantUids' | 'active'>,
    uid: string,
  ): Promise<void> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    const changed = current && (current.text !== fields.text || current.date !== fields.date)
    await writeCasaRecord(ws, CASA_COLLECTIONS.agreements, {
      id: current?.id ?? crypto.randomUUID(),
      workspaceId: ws,
      ...fields,
      history: [
        ...(current?.history ?? []),
        ...(changed ? [{ text: current.text, date: current.date }] : []),
      ],
      schemaVersion: 1,
      createdBy: current?.createdBy ?? uid,
      updatedBy: uid,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      version: current ? current.version + 1 : 0,
    })
  }

  /** Cria ou altera o limite mensal de uma categoria numa moeda. */
  async function saveBudget(
    fields: Pick<CasaBudget, 'category' | 'currency' | 'cents' | 'active'>,
    uid: string,
  ): Promise<void> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    const id = casaBudgetId(fields.currency, fields.category)
    const current = budgets.value?.find((budget) => budget.id === id)
    await writeCasaRecord(ws, CASA_COLLECTIONS.budgets, {
      id,
      workspaceId: ws,
      ...fields,
      schemaVersion: 1,
      createdBy: current?.createdBy ?? uid,
      updatedBy: uid,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      version: current ? current.version + 1 : 0,
    })
  }

  /** Põe ingredientes na lista, menos os que já estão lá. Devolve quantos entraram. */
  async function addMenuItems(
    weekStart: string,
    items: MenuItem[],
    listId: string,
    uid: string,
  ): Promise<number> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    const entries = menuListEntries(weekStart, items, shopping.value, listId)
    await writeCasaShopping(
      ws,
      entries.map(({ id, current, item }) => ({
        id,
        workspaceId: ws,
        ...item,
        // As regras não deixam retirar a lista de um item que já teve uma.
        ...(listId === CASA_DEFAULT_LIST_ID && !current?.listId ? {} : { listId }),
        state: 'to_buy',
        schemaVersion: 1,
        createdBy: current?.createdBy ?? uid,
        updatedBy: uid,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
        version: current ? current.version + 1 : 0,
      })),
    )
    return entries.length
  }

  async function sendMenu(weekStart: string, requestId: string): Promise<number> {
    const { recipients } = await sendMenuCall({
      workspaceId: requireSpace(),
      weekStart,
      requestId,
    })
    return recipients
  }

  function savePurchase(input: SavePurchaseInput): Promise<CasaPurchase> {
    return savePurchaseCall(input)
  }

  async function deletePurchase({ workspaceId, id, version }: CasaPurchase): Promise<void> {
    await deletePurchaseCall({ workspaceId, purchaseId: id, baseVersion: version ?? 0 })
  }

  function saveSettlement(input: SaveSettlementInput): Promise<CasaSettlement> {
    return saveSettlementCall(input)
  }

  function readReceipt(input: ReadReceiptInput): Promise<ReceiptDraft> {
    return readReceiptCall(input)
  }

  return {
    workspaceId,
    people,
    links,
    groups,
    products,
    stockEntries,
    menus,
    menuSends,
    agreements,
    budgets,
    shopping,
    shoppingLists,
    purchases,
    settlements,
    loading,
    error,
    invalidCount,
    activePeople,
    peopleById,
    lists,
    balances,
    suggested,
    start,
    stop,
    addPerson,
    setPersonActive,
    saveGroup,
    saveProducts,
    linkMe,
    unlink,
    addShoppingItem,
    setShoppingState,
    saveShoppingList,
    setShoppingListState,
    saveMenu,
    saveAgreement,
    saveBudget,
    addMenuItems,
    sendMenu,
    savePurchase,
    deletePurchase,
    saveSettlement,
    readReceipt,
  }
})
