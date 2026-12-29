import { randomUUID } from 'node:crypto'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { onCall } from 'firebase-functions/v2/https'
import {
  ASSISTANT_MONTHLY_USD_MAX,
  AskAssistantInputSchema,
  AssistantConversationInputSchema,
  AssistantSettingsSchema,
  AuthorizeAssistantSpaceInputSchema,
  DeleteAssistantConversationInputSchema,
  ResolveAssistantCaptureInputSchema,
  SearchByMeaningInputSchema,
} from '@lifeos/contracts'
import { createAssistantService, type AssistantService } from '../application/assistant.service'
import { createAssistantStore } from '../infrastructure/assistant-store'
import { createGemini } from '../infrastructure/gemini'
import { parseInput, REGION, requireCaller, run } from './callables'

/** Sem ASSISTANT_MONTHLY_USD o recurso fica desativado. O contrato limita o valor (ADR-150). */
export function monthlyMicros(value = process.env.ASSISTANT_MONTHLY_USD): number {
  const usd = Number(value)
  return usd > 0 ? Math.floor(Math.min(usd, ASSISTANT_MONTHLY_USD_MAX) * 1_000_000) : 0
}

let cached: AssistantService | undefined
function service(): AssistantService {
  cached ??= createAssistantService({
    store: createAssistantStore(getFirestore()),
    provider: createGemini(),
    monthlyMicros: monthlyMicros(),
    now: () => new Date(),
    newId: randomUUID,
    // Só o nome do erro: a mensagem pode ter conteúdo da pessoa.
    logError: (error) =>
      logger.error('assistant.error', {
        errorName: error instanceof Error ? error.name : 'unknown',
      }),
  })
  return cached
}

const options = { region: REGION } as const
/** Lê muitos registros e espera o provedor. Poucas instâncias seguram o custo. */
const heavy = { region: REGION, timeoutSeconds: 180, memory: '512MiB', maxInstances: 3 } as const

export const assistantOverview = onCall(options, (request) => {
  const { uid } = requireCaller(request)
  return run('assistantOverview', () => service().overview(uid))
})

export const saveAssistantSettings = onCall(options, (request) => {
  const { uid } = requireCaller(request)
  const input = parseInput(AssistantSettingsSchema, request.data)
  return run('saveAssistantSettings', () => service().saveSettings(uid, input))
})

export const authorizeAssistantSpace = onCall(options, (request) => {
  const { uid } = requireCaller(request)
  const input = parseInput(AuthorizeAssistantSpaceInputSchema, request.data)
  return run('authorizeAssistantSpace', () => service().authorizeSpace(uid, input))
})

export const askAssistant = onCall(heavy, (request) => {
  const { uid } = requireCaller(request)
  const input = parseInput(AskAssistantInputSchema, request.data)
  return run('askAssistant', () => service().ask(uid, input))
})

export const searchByMeaning = onCall(heavy, (request) => {
  const { uid } = requireCaller(request)
  const input = parseInput(SearchByMeaningInputSchema, request.data)
  return run('searchByMeaning', () => service().searchByMeaning(uid, input.query))
})

export const assistantConversation = onCall(options, (request) => {
  const { uid } = requireCaller(request)
  const input = parseInput(AssistantConversationInputSchema, request.data)
  return run('assistantConversation', () => service().conversation(uid, input.id))
})

export const deleteAssistantConversation = onCall(options, (request) => {
  const { uid } = requireCaller(request)
  const input = parseInput(DeleteAssistantConversationInputSchema, request.data)
  return run('deleteAssistantConversation', () => service().deleteConversations(uid, input.id))
})

export const resolveAssistantCapture = onCall(options, (request) => {
  const { uid } = requireCaller(request)
  const input = parseInput(ResolveAssistantCaptureInputSchema, request.data)
  return run('resolveAssistantCapture', () => service().resolveCapture(uid, input))
})
