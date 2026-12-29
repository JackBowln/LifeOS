import { GoogleAuth } from 'google-auth-library'
import {
  ProviderError,
  type AssistantProvider,
  type GenerateRequest,
  type ModelContent,
} from '../application/assistant-provider'

/** Endereço multirregional: o Google processa os dados dentro da União Europeia (ADR-150). */
const HOST = 'https://aiplatform.eu.rep.googleapis.com/v1'
const CHAT_MODEL = 'gemini-3.5-flash-lite'
const SEARCH_MODEL = 'gemini-embedding-2'
const DIMENSIONS = 768
const TIMEOUT_MS = 30_000

interface Usage {
  promptTokenCount?: number
  toolUsePromptTokenCount?: number
  candidatesTokenCount?: number
  thoughtsTokenCount?: number
}
interface GenerateResponse {
  candidates?: { content?: ModelContent; finishReason?: string }[]
  usageMetadata?: Usage
}
interface EmbedResponse {
  embedding?: { values?: number[] }
  usageMetadata?: Usage
}

export type PostJson = <T>(url: string, data: unknown) => Promise<T>

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })

/** Conta de serviço das funções, como no Cloud Vision: não há chave para guardar. */
const postWithServiceAccount: PostJson = async <T>(path: string, data: unknown) => {
  const [client, project] = await Promise.all([auth.getClient(), auth.getProjectId()])
  const url = `${HOST}/projects/${project}/locations/eu/publishers/google/models/${path}`
  return (await client.request<T>({ url, method: 'POST', data, timeout: TIMEOUT_MS })).data
}

export function createGemini(post: PostJson = postWithServiceAccount): AssistantProvider {
  /** Só o status segue adiante: a mensagem do Google pode repetir o texto enviado. */
  async function send<T>(path: string, data: unknown): Promise<T> {
    try {
      return await post<T>(path, data)
    } catch (error) {
      const { status, response } = error as { status?: unknown; response?: { status?: unknown } }
      const code = Number(response?.status ?? status)
      throw new ProviderError(code >= 400, Number.isInteger(code) ? `http_${code}` : 'network')
    }
  }

  return {
    async generate(request: GenerateRequest) {
      const res = await send<GenerateResponse>(`${CHAT_MODEL}:generateContent`, {
        systemInstruction: { parts: [{ text: request.instructions }] },
        contents: request.contents,
        tools: [{ functionDeclarations: request.tools }],
        toolConfig: { functionCallingConfig: { mode: request.allowTools ? 'AUTO' : 'NONE' } },
        generationConfig: {
          maxOutputTokens: request.maxOutputTokens,
          thinkingConfig: { thinkingLevel: 'LOW' },
        },
      })
      const usage = res.usageMetadata
      return {
        // Volta intacto na próxima chamada: o modelo exige a assinatura das partes.
        content: res.candidates?.[0]?.content ?? null,
        tokens:
          usage?.promptTokenCount === undefined
            ? null
            : {
                input: usage.promptTokenCount + (usage.toolUsePromptTokenCount ?? 0),
                output: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
              },
      }
    },

    async embed(text) {
      const res = await send<EmbedResponse>(`${SEARCH_MODEL}:embedContent`, {
        content: { parts: [{ text }] },
        embedContentConfig: { outputDimensionality: DIMENSIONS },
      })
      const vector = res.embedding?.values
      if (vector?.length !== DIMENSIONS) throw new ProviderError(false, 'bad_vector')
      return { vector, tokens: res.usageMetadata?.promptTokenCount ?? null }
    },
  }
}
