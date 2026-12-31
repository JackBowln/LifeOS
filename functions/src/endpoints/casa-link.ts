import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import {
  CasaListInputSchema,
  MarkSharedItemInputSchema,
  ReadSharedListInputSchema,
} from '@lifeos/contracts'
import { createCasaLinkService, type CasaLinkService } from '../application/casa-link.service'
import { generateInviteToken } from '../domain/invites'
import { createCasaLinkStore } from '../infrastructure/casa-link-store'
import { parseInput, REGION, requireCaller, run } from './callables'

let cached: CasaLinkService | undefined
function service(): CasaLinkService {
  cached ??= createCasaLinkService({
    store: createCasaLinkStore(getFirestore()),
    now: () => new Date(),
    newToken: generateInviteToken,
  })
  return cached
}

/** Gera o link de uma lista e desliga o anterior. O token só existe nesta resposta (ADR-154). */
export const createCasaListLink = onCall({ region: REGION }, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CasaListInputSchema, request.data)
  return run('createCasaListLink', () => service().create(caller.uid, input))
})

export const getCasaListLink = onCall({ region: REGION }, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CasaListInputSchema, request.data)
  return run('getCasaListLink', () => service().status(caller.uid, input))
})

export const revokeCasaListLink = onCall({ region: REGION }, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CasaListInputSchema, request.data)
  return run('revokeCasaListLink', () => service().revoke(caller.uid, input))
})

/** Sem conta: quem tem o token entra. O limite de instâncias segura o custo de quem insiste. */
const publicOptions = { region: REGION, maxInstances: 3 } as const

export const readSharedList = onCall(publicOptions, (request) => {
  const { token } = parseInput(ReadSharedListInputSchema, request.data)
  return run('readSharedList', () => service().read(token))
})

export const markSharedItem = onCall(publicOptions, (request) => {
  const { token, itemId, bought } = parseInput(MarkSharedItemInputSchema, request.data)
  return run('markSharedItem', () => service().mark(token, itemId, bought))
})
