/** Porta do provedor de IA. As partes seguem o formato do Gemini e voltam sem alteração. */
export interface ModelPart {
  text?: string
  thought?: boolean
  functionCall?: { id?: string; name?: string; args?: Record<string, unknown> }
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> }
}
export interface ModelContent {
  role?: string
  parts?: ModelPart[]
}

export interface GenerateRequest {
  instructions: string
  contents: ModelContent[]
  tools: readonly object[]
  allowTools: boolean
  maxOutputTokens: number
}

export interface AssistantProvider {
  generate(request: GenerateRequest): Promise<{
    content: ModelContent | null
    tokens: { input: number; output: number } | null
  }>
  /** Vetor já normalizado: o produto escalar é a semelhança. */
  embed(text: string): Promise<{ vector: number[]; tokens: number | null }>
}

/** `refused`: o provedor respondeu com erro, então a chamada não é cobrada. */
export class ProviderError extends Error {
  constructor(
    readonly refused: boolean,
    readonly reason: string,
  ) {
    super(reason)
    this.name = `ProviderError.${reason}`
  }
}
