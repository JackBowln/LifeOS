import { collection, doc, onSnapshot, setDoc, type QueryDocumentSnapshot } from 'firebase/firestore'
import { FirebaseError } from 'firebase/app'
import { httpsCallable } from 'firebase/functions'
import type { z } from 'zod'
import {
  CasaPersonSchema,
  CasaPurchaseSchema,
  CasaSettlementSchema,
  CasaShoppingItemSchema,
  type CasaPerson,
  type CasaPurchase,
  type CasaSettlement,
  type CasaShoppingItem,
  type ReadReceiptInput,
  type ReceiptDraft,
  type SavePurchaseInput,
  type SaveSettlementInput,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'

/** Coleções do módulo Casa dentro do espaço. Nomes espelham firestore.rules. */
export const CASA_COLLECTIONS = {
  people: 'casaPeople',
  shopping: 'casaShopping',
  purchases: 'casaPurchases',
  settlements: 'casaSettlements',
} as const

export class CasaApiError extends Error {
  constructor(message: string) {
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
): () => void {
  const { db } = getFirebase()
  return onSnapshot(
    collection(db, `workspaces/${workspaceId}/${name}`),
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
  shopping: CasaShoppingItemSchema,
  purchases: CasaPurchaseSchema,
  settlements: CasaSettlementSchema,
}

/** Grava pessoa ou item da lista (escrita direta, com versão otimista nas regras). */
export async function writeCasaRecord(
  workspaceId: string,
  name: typeof CASA_COLLECTIONS.people | typeof CASA_COLLECTIONS.shopping,
  record: CasaPerson | CasaShoppingItem,
): Promise<void> {
  const { db } = getFirebase()
  await setDoc(doc(db, `workspaces/${workspaceId}/${name}/${record.id}`), record)
}

/** Chama uma função de dinheiro. O servidor recalcula e confere tudo. */
async function callCasa<I, O>(name: string, input: I): Promise<O> {
  const { functions } = getFirebase()
  try {
    const result = await httpsCallable<I, O>(functions, name)(input)
    return result.data
  } catch (error) {
    if (error instanceof FirebaseError && error.message) throw new CasaApiError(error.message)
    throw new CasaApiError('Não foi possível gravar agora. Tente novamente.')
  }
}

export function savePurchaseCall(input: SavePurchaseInput): Promise<CasaPurchase> {
  return callCasa<SavePurchaseInput, CasaPurchase>('saveCasaPurchase', input)
}

export function saveSettlementCall(input: SaveSettlementInput): Promise<CasaSettlement> {
  return callCasa<SaveSettlementInput, CasaSettlement>('saveCasaSettlement', input)
}

/** Lê uma foto de recibo no servidor. Devolve um rascunho; nada é gravado. */
export function readReceiptCall(input: ReadReceiptInput): Promise<ReceiptDraft> {
  return callCasa<ReadReceiptInput, ReceiptDraft>('readReceipt', input)
}
