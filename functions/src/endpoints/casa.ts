import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import {
  DeletePurchaseInputSchema,
  SavePurchaseInputSchema,
  SaveSettlementInputSchema,
  SendMenuInputSchema,
} from '@lifeos/contracts'
import { createCasaService, type CasaService } from '../application/casa.service'
import { createCasaMenuService } from '../application/casa-menu.service'
import { createCasaMenuStore } from '../infrastructure/casa-menu-store'
import { createCasaStore } from '../infrastructure/casa-store'
import { RESEND_API_KEY } from '../infrastructure/integrations'
import { createResendMailer } from '../infrastructure/resend'
import { parseInput, REGION, requireCaller, run } from './callables'

let service: CasaService | undefined

/** Serviço criado sob demanda, para que importar o módulo não toque no banco. */
function casa(): CasaService {
  service ??= createCasaService({ store: createCasaStore(getFirestore()), now: () => new Date() })
  return service
}

const callableOptions = { region: REGION } as const

/** Grava uma compra: o servidor recalcula o total e a divisão (ADR-084). */
export const saveCasaPurchase = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(SavePurchaseInputSchema, request.data)
  return run('saveCasaPurchase', () => casa().savePurchase(input, caller.uid))
})

/** Exclui uma compra: ela sai dos saldos, e o registro fica guardado (ADR-100). */
export const deleteCasaPurchase = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(DeletePurchaseInputSchema, request.data)
  return run('deleteCasaPurchase', () => casa().deletePurchase(input, caller.uid))
})

/** Grava um acerto entre duas pessoas. Não é despesa (ADR-084). */
export const saveCasaSettlement = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(SaveSettlementInputSchema, request.data)
  return run('saveCasaSettlement', () => casa().saveSettlement(input, caller.uid))
})

/** Envia o cardápio da semana aos membros do espaço com e-mail confirmado (ADR-101). */
export const sendCasaMenu = onCall(
  { region: REGION, secrets: [RESEND_API_KEY], timeoutSeconds: 60 },
  (request) => {
    const caller = requireCaller(request)
    const input = parseInput(SendMenuInputSchema, request.data)
    return run('sendCasaMenu', () =>
      createCasaMenuService({
        store: createCasaMenuStore(getFirestore(), getAuth()),
        mailer: createResendMailer(RESEND_API_KEY.value()),
        now: () => new Date(),
      }).send(input, caller.uid),
    )
  },
)
