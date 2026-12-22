import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  computeBalances,
  suggestTransfers,
  type CasaPerson,
  type CasaPurchase,
  type CasaSettlement,
  type CasaShoppingItem,
  type ReadReceiptInput,
  type ReceiptDraft,
  type SavePurchaseInput,
  type SaveSettlementInput,
} from '@lifeos/contracts'
import {
  CASA_COLLECTIONS,
  casaSchemas,
  readReceiptCall,
  savePurchaseCall,
  saveSettlementCall,
  subscribeCasa,
  writeCasaRecord,
} from './casa.repo'

type Subscription = () => void

/** Estado da Casa do espaço ativo. Dinheiro só muda pelo servidor; pessoas e lista são gravadas daqui. */
export const useCasaStore = defineStore('casa', () => {
  const workspaceId = ref<string | null>(null)
  const people = ref<CasaPerson[]>([])
  const shopping = ref<CasaShoppingItem[]>([])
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
  const openShopping = computed(() =>
    shopping.value
      .filter((item) => item.state !== 'removed')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  )
  const balances = computed(() => computeBalances(purchases.value, settlements.value))
  const suggested = computed(() => {
    const result: Record<string, ReturnType<typeof suggestTransfers>> = {}
    for (const [currency, byPerson] of Object.entries(balances.value)) {
      result[currency] = suggestTransfers(byPerson)
    }
    return result
  })

  function start(id: string): void {
    stop()
    workspaceId.value = id
    loading.value = true
    error.value = null
    let pending = 4
    const done = () => {
      pending -= 1
      if (pending === 0) loading.value = false
    }
    const fail = (message: string) => {
      error.value = message
      loading.value = false
    }
    subscriptions = [
      subscribeCasa(id, CASA_COLLECTIONS.people, casaSchemas.people, {
        onData: (items, invalid) => {
          people.value = items
          invalidCount.value = invalid
          done()
        },
        onError: fail,
      }),
      subscribeCasa(id, CASA_COLLECTIONS.shopping, casaSchemas.shopping, {
        onData: (items) => {
          shopping.value = items
          done()
        },
        onError: fail,
      }),
      subscribeCasa(id, CASA_COLLECTIONS.purchases, casaSchemas.purchases, {
        onData: (items) => {
          purchases.value = items
          done()
        },
        onError: fail,
      }),
      subscribeCasa(id, CASA_COLLECTIONS.settlements, casaSchemas.settlements, {
        onData: (items) => {
          settlements.value = items
          done()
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
    shopping.value = []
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

  async function addShoppingItem(name: string, qty: string, uid: string): Promise<void> {
    const ws = requireSpace()
    const now = new Date().toISOString()
    await writeCasaRecord(ws, CASA_COLLECTIONS.shopping, {
      id: crypto.randomUUID(),
      workspaceId: ws,
      name: name.trim(),
      qty: qty.trim(),
      state: 'to_buy',
      schemaVersion: 1,
      createdBy: uid,
      updatedBy: uid,
      createdAt: now,
      updatedAt: now,
      version: 0,
    })
  }

  async function setShoppingState(
    item: CasaShoppingItem,
    state: CasaShoppingItem['state'],
    uid: string,
  ): Promise<void> {
    await writeCasaRecord(requireSpace(), CASA_COLLECTIONS.shopping, {
      ...item,
      state,
      updatedBy: uid,
      updatedAt: new Date().toISOString(),
      version: item.version + 1,
    })
  }

  function savePurchase(input: SavePurchaseInput): Promise<CasaPurchase> {
    return savePurchaseCall(input)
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
    shopping,
    purchases,
    settlements,
    loading,
    error,
    invalidCount,
    activePeople,
    peopleById,
    openShopping,
    balances,
    suggested,
    start,
    stop,
    addPerson,
    setPersonActive,
    addShoppingItem,
    setShoppingState,
    savePurchase,
    saveSettlement,
    readReceipt,
  }
})
