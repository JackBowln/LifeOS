import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import {
  DeletePurchaseInputSchema,
  SavePurchaseInputSchema,
  SaveSettlementInputSchema,
  SendMenuInputSchema,
  ManageMenuGuestsInputSchema,
  ChooseMenuEmailInputSchema,
} from '@lifeos/contracts'
import { createCasaService, type CasaService } from '../application/casa.service'
import { createCasaMenuService } from '../application/casa-menu.service'
import { createMenuGuestService } from '../application/casa-menu-guests.service'
import { generateInviteToken } from '../domain/invites'
import { createCasaMenuStore, createMenuGuestStore } from '../infrastructure/casa-menu-store'
import { createCasaStore } from '../infrastructure/casa-store'
import { RESEND_API_KEY } from '../infrastructure/integrations'
import { createResendMailer } from '../infrastructure/resend'
import { APP_URL, parseInput, REGION, requireCaller, run } from './callables'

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
        appUrl: APP_URL,
      }).send(input, caller.uid),
    )
  },
)

const menuGuests = (apiKey: string) =>
  createMenuGuestService({
    store: createMenuGuestStore(getFirestore()),
    mailer: createResendMailer(apiKey),
    now: () => new Date(),
    appUrl: APP_URL,
    newToken: generateInviteToken,
  })

/** Lista, convida ou remove quem recebe o cardápio sem ter conta (ADR-171). */
export const manageCasaMenuGuests = onCall(
  { region: REGION, secrets: [RESEND_API_KEY], timeoutSeconds: 60 },
  (request) => {
    const caller = requireCaller(request)
    const input = parseInput(ManageMenuGuestsInputSchema, request.data)
    return run('manageCasaMenuGuests', () =>
      menuGuests(RESEND_API_KEY.value()).manage(input, caller),
    )
  },
)

/** Sem conta: confirma ou sai pelo link do e-mail. O limite de instâncias segura quem insiste. */
export const chooseCasaMenuEmail = onCall({ region: REGION, maxInstances: 3 }, (request) => {
  const { token, receive } = parseInput(ChooseMenuEmailInputSchema, request.data)
  return run('chooseCasaMenuEmail', () => menuGuests('').choose(token, receive))
})
