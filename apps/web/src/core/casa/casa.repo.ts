import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { FirebaseError } from 'firebase/app'
import { httpsCallable } from 'firebase/functions'
import type { z } from 'zod'
import {
  CasaAgreementSchema,
  CasaBudgetSchema,
  CasaGroupSchema,
  CasaMenuSchema,
  CasaMenuSendSchema,
  CasaPersonLinkSchema,
  CasaPersonSchema,
  CasaProductSchema,
  CasaPurchaseSchema,
  CasaSettlementSchema,
  CasaShoppingItemSchema,
  CasaShoppingListSchema,
  CasaStockEntrySchema,
  type CasaAgreement,
  type CasaBudget,
  type CasaGroup,
  type CasaListInput,
  type CasaListLinkStatus,
  type CasaMenu,
  type CasaPerson,
  type CasaPersonLinkInput,
  type CasaProduct,
  type CasaPurchase,
  type CasaSettlement,
  type CasaSharedList,
  type CasaShoppingItem,
  type CasaShoppingList,
  type CasaStockEntry,
  type CreatedCasaListLink,
  type DeletePurchaseInput,
  type MarkSharedItemInput,
  type ReadReceiptInput,
  type ReceiptDraft,
  type SavePurchaseInput,
  type SaveSettlementInput,
  type SendMenuInput,
  type CasaMenuGuest,
  type CasaMenuGuestView,
  type ChooseMenuEmailInput,
  type ManageMenuGuestsInput,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'
import { functionMessage } from '@/core/firebase/function-error'
import { OFFLINE_MESSAGE } from '@/core/offline/errors'
import { assertOnline, isOnline } from '@/core/offline/network'
import { outbox } from '@/core/offline/outbox'
import { creationOf, subscribeWithOutbox } from '@/core/work/work.repo'

/** Coleções do módulo Casa dentro do espaço. Nomes espelham firestore.rules. */
export const CASA_COLLECTIONS = {
  people: 'casaPeople',
  groups: 'casaGroups',
  links: 'casaPersonLinks',
  products: 'casaProducts',
  stockEntries: 'casaStockEntries',
  shopping: 'casaShopping',
  shoppingLists: 'casaShoppingLists',
  menus: 'casaMenus',
  menuSends: 'casaMenuSends',
  agreements: 'casaAgreements',
  budgets: 'casaBudgets',
  purchases: 'casaPurchases',
  settlements: 'casaSettlements',
} as const

export class CasaApiError extends Error {
  constructor(
    message: string,
    /** Código do domínio, quando o servidor recusou o pedido. */
    readonly code?: string,
  ) {
    super(message)
    this.name = 'CasaApiError'
  }
}

/** Assina uma coleção da Casa em tempo real. Registros fora do contrato são descartados e contados. */
export function subscribeCasa<S extends z.ZodType>(
  workspaceId: string,
  name: (typeof CASA_COLLECTIONS)[keyof typeof CASA_COLLECTIONS],
  schema: S,
  handlers: {
    onData: (items: z.infer<S>[], invalid: number) => void
    onError: (message: string) => void
  },
  /** Só registros de que esta conta participa. As regras exigem o filtro nos acordos. */
  participantUid?: string,
): () => void {
  const { db } = getFirebase()
  const all = collection(db, `workspaces/${workspaceId}/${name}`)
  return onSnapshot(
    participantUid ? query(all, where('participantUids', 'array-contains', participantUid)) : all,
    (snapshot) => {
      const items: z.infer<S>[] = []
      let invalid = 0
      snapshot.docs.forEach((document: QueryDocumentSnapshot) => {
        const parsed = schema.safeParse(document.data())
        if (parsed.success) items.push(parsed.data)
        else invalid += 1
      })
      handlers.onData(items, invalid)
    },
    () => handlers.onError('Não foi possível carregar a Casa agora. Verifique sua conexão.'),
  )
}

export const casaSchemas = {
  people: CasaPersonSchema,
  groups: CasaGroupSchema,
  links: CasaPersonLinkSchema,
  products: CasaProductSchema,
  stockEntries: CasaStockEntrySchema,
  shopping: CasaShoppingItemSchema,
  shoppingLists: CasaShoppingListSchema,
  menus: CasaMenuSchema,
  menuSends: CasaMenuSendSchema,
  agreements: CasaAgreementSchema,
  budgets: CasaBudgetSchema,
  purchases: CasaPurchaseSchema,
  settlements: CasaSettlementSchema,
}

/** Grava pessoa, grupo, cardápio, acordo ou orçamento (escrita direta, com versão otimista nas regras). */
export async function writeCasaRecord(
  workspaceId: string,
  name: (typeof CASA_COLLECTIONS)['people' | 'groups' | 'menus' | 'agreements' | 'budgets'],
  record: CasaPerson | CasaGroup | CasaMenu | CasaAgreement | CasaBudget,
): Promise<void> {
  assertOnline()
  const { db } = getFirebase()
  await setDoc(doc(db, `workspaces/${workspaceId}/${name}/${record.id}`), record)
}

/** Grava produtos num lote só. Com `entry`, a compra fica marcada como já somada ao estoque. */
export async function writeCasaProducts(
  workspaceId: string,
  products: CasaProduct[],
  entry: CasaStockEntry | null,
): Promise<void> {
  assertOnline()
  const { db } = getFirebase()
  const batch = writeBatch(db)
  const ref = (name: string, id: string) => doc(db, `workspaces/${workspaceId}/${name}/${id}`)
  for (const product of products) batch.set(ref(CASA_COLLECTIONS.products, product.id), product)
  if (entry) batch.set(ref(CASA_COLLECTIONS.stockEntries, entry.id), entry)
  await batch.commit()
}

type ShoppingCollection = (typeof CASA_COLLECTIONS)['shopping' | 'shoppingLists']

/** Assina itens ou listas de compras, com o que ainda espera envio por cima. */
export function subscribeShopping<S extends z.ZodType>(
  workspaceId: string,
  name: ShoppingCollection,
  schema: S,
  handlers: Parameters<typeof subscribeWithOutbox<S>>[3],
): () => void {
  const path = `workspaces/${workspaceId}/${name}`
  return subscribeWithOutbox(collection(getFirebase().db, path), path, schema, handlers)
}

/**
 * Itens e listas de compras sempre passam pela fila (ADR-152), com ou sem internet: aparecem na hora,
 * e as mudanças seguidas do mesmo item chegam em ordem.
 */
export function createShopping(
  name: ShoppingCollection,
  record: CasaShoppingItem | CasaShoppingList,
): void {
  const path = `workspaces/${record.workspaceId}/${name}`
  outbox.put({ ...creationOf(path, record.id, record), lastWins: true })
}

export function changeShopping(
  name: ShoppingCollection,
  record: CasaShoppingItem | CasaShoppingList,
  changes: { state?: string; name?: string },
  uid: string,
): void {
  outbox.put({
    path: `workspaces/${record.workspaceId}/${name}`,
    id: record.id,
    uid,
    kind: 'update',
    base: record.version,
    changes,
    removed: [],
    at: new Date().toISOString(),
    history: 'never',
    lastWins: true,
  })
}

/** Algum destes itens ainda tem mudança a caminho da conta? */
export function shoppingPending(items: readonly CasaShoppingItem[]): boolean {
  return items.some(
    ({ workspaceId, id }) =>
      outbox.find(`workspaces/${workspaceId}/${CASA_COLLECTIONS.shopping}`, id)?.status ===
      'pending',
  )
}

/** Grava itens do cardápio na lista num lote só: ou entram todos, ou nenhum. */
export async function writeCasaShopping(
  workspaceId: string,
  items: CasaShoppingItem[],
): Promise<void> {
  assertOnline()
  const { db } = getFirebase()
  const batch = writeBatch(db)
  for (const item of items) {
    batch.set(doc(db, `workspaces/${workspaceId}/${CASA_COLLECTIONS.shopping}/${item.id}`), item)
  }
  await batch.commit()
}

/** Chama uma função do servidor, que confere tudo de novo. */
async function callCasa<I, O>(name: string, input: I): Promise<O> {
  const { functions } = getFirebase()
  if (!isOnline.value) throw new CasaApiError(OFFLINE_MESSAGE)
  try {
    const result = await httpsCallable<I, O>(functions, name)(input)
    return result.data
  } catch (error) {
    if (error instanceof FirebaseError && error.message)
      throw new CasaApiError(
        functionMessage(error),
        (error as { details?: { code?: string } }).details?.code,
      )
    throw new CasaApiError('Não foi possível gravar agora. Tente novamente.')
  }
}

export function savePurchaseCall(input: SavePurchaseInput): Promise<CasaPurchase> {
  return callCasa<SavePurchaseInput, CasaPurchase>('saveCasaPurchase', input)
}

export function deletePurchaseCall(input: DeletePurchaseInput): Promise<CasaPurchase> {
  return callCasa<DeletePurchaseInput, CasaPurchase>('deleteCasaPurchase', input)
}

export function saveSettlementCall(input: SaveSettlementInput): Promise<CasaSettlement> {
  return callCasa<SaveSettlementInput, CasaSettlement>('saveCasaSettlement', input)
}

export function sendMenuCall(input: SendMenuInput): Promise<{ recipients: number }> {
  return callCasa<SendMenuInput, { recipients: number }>('sendCasaMenu', input)
}

export function manageMenuGuestsCall(
  input: ManageMenuGuestsInput,
): Promise<{ guests: CasaMenuGuestView[] }> {
  return callCasa<ManageMenuGuestsInput, { guests: CasaMenuGuestView[] }>(
    'manageCasaMenuGuests',
    input,
  )
}

export function chooseMenuEmailCall(
  input: ChooseMenuEmailInput,
): Promise<Pick<CasaMenuGuest, 'state'>> {
  return callCasa<ChooseMenuEmailInput, Pick<CasaMenuGuest, 'state'>>('chooseCasaMenuEmail', input)
}

export function listLinkCall(input: CasaListInput): Promise<CasaListLinkStatus> {
  return callCasa<CasaListInput, CasaListLinkStatus>('getCasaListLink', input)
}

export function createListLinkCall(input: CasaListInput): Promise<CreatedCasaListLink> {
  return callCasa<CasaListInput, CreatedCasaListLink>('createCasaListLink', input)
}

export function revokeListLinkCall(input: CasaListInput): Promise<CasaListLinkStatus> {
  return callCasa<CasaListInput, CasaListLinkStatus>('revokeCasaListLink', input)
}

/** Sem conta: vale o token do link (ADR-154). */
export function readSharedListCall(token: string): Promise<CasaSharedList> {
  return callCasa<{ token: string }, CasaSharedList>('readSharedList', { token })
}

export function markSharedItemCall(input: MarkSharedItemInput): Promise<void> {
  return callCasa<MarkSharedItemInput, void>('markSharedItem', input)
}

/** Vincula a conta de quem está usando o app (só o dono do espaço; os demais, por convite). */
export function linkOwnPersonCall(input: CasaPersonLinkInput): Promise<void> {
  return callCasa<CasaPersonLinkInput, void>('linkOwnCasaPerson', input)
}

export function unlinkPersonCall(input: CasaPersonLinkInput): Promise<void> {
  return callCasa<CasaPersonLinkInput, void>('unlinkCasaPerson', input)
}

/** Pessoas ativas da Casa ainda sem conta vinculada, para escolher no convite. */
export async function loadUnlinkedPeople(workspaceId: string): Promise<CasaPerson[]> {
  const { db } = getFirebase()
  const [people, links] = await Promise.all(
    [CASA_COLLECTIONS.people, CASA_COLLECTIONS.links].map((name) =>
      getDocs(collection(db, `workspaces/${workspaceId}/${name}`)),
    ),
  )
  const linked = new Set(links!.docs.map((document) => document.id))
  return people!.docs
    .flatMap((document) => CasaPersonSchema.safeParse(document.data()).data ?? [])
    .filter((person) => person.active && !linked.has(person.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

/** Lê uma foto de recibo no servidor. Devolve um rascunho; nada é gravado. */
export function readReceiptCall(input: ReadReceiptInput): Promise<ReceiptDraft> {
  return callCasa<ReadReceiptInput, ReceiptDraft>('readReceipt', input)
}
