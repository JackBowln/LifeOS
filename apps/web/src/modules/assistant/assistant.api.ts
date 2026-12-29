import type {
  AskAssistantInput,
  AssistantConversation,
  AssistantOverview,
  AssistantReply,
  AssistantSettings,
  AssistantTurn,
  MeaningSearchResult,
  ResolveAssistantCaptureInput,
} from '@lifeos/contracts'
import { call } from '@/core/spaces/spaces.api'

/** O mesmo tempo das funções: antes disso, a resposta paga se perderia. */
const SLOW_MS = 180_000

export const assistantApi = {
  overview: () => call<AssistantOverview>('assistantOverview', {}),
  saveSettings: (input: AssistantSettings) =>
    call<AssistantSettings>('saveAssistantSettings', { ...input }),
  authorizeSpace: (workspaceId: string, allowed: boolean) =>
    call<{ assistantAt: string | null }>('authorizeAssistantSpace', { workspaceId, allowed }),
  ask: (input: AskAssistantInput) => call<AssistantReply>('askAssistant', { ...input }, SLOW_MS),
  searchByMeaning: (query: string) =>
    call<MeaningSearchResult>('searchByMeaning', { query }, SLOW_MS),
  conversation: (id: string) => call<AssistantConversation>('assistantConversation', { id }),
  deleteConversation: (id: string | null) =>
    call<{ deleted: boolean }>('deleteAssistantConversation', { id }),
  resolveCapture: (input: ResolveAssistantCaptureInput) =>
    call<AssistantTurn>('resolveAssistantCapture', { ...input }),
}
