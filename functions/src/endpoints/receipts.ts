import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import { ReadReceiptInputSchema } from '@lifeos/contracts'
import { createReceiptsService, type ReceiptsService } from '../application/receipts.service'
import { createReceiptsStore } from '../infrastructure/receipts-store'
import { createVisionReader } from '../infrastructure/vision'
import { parseInput, REGION, requireCaller, run } from './callables'

let service: ReceiptsService | undefined

/** Serviço criado sob demanda, para que importar o módulo não toque no banco nem na API. */
function receipts(): ReceiptsService {
  service ??= createReceiptsService({
    store: createReceiptsStore(getFirestore()),
    vision: createVisionReader(),
    now: () => new Date(),
  })
  return service
}

/** Lê uma foto de nota ou recibo com o Cloud Vision e devolve um rascunho para revisão (ADR-083). */
export const readReceipt = onCall(
  { region: REGION, memory: '512MiB', timeoutSeconds: 60 },
  (request) => {
    const caller = requireCaller(request)
    const input = parseInput(ReadReceiptInputSchema, request.data)
    return run('readReceipt', () => receipts().read(input, caller.uid))
  },
)
