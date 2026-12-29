import { describe, expect, it, vi } from 'vitest'
import { ProviderError } from '../application/assistant-provider'
import { monthlyMicros } from '../endpoints/assistant'
import { createGemini, type PostJson } from './gemini'

const answering = (reply: unknown) => {
  const post = vi.fn(async () => reply)
  return { post, gemini: createGemini(post as unknown as PostJson) }
}
const request = {
  instructions: 'Regras',
  contents: [{ role: 'user', parts: [{ text: 'Oi' }] }],
  tools: [{ name: 'buscar' }],
  allowTools: true,
  maxOutputTokens: 100,
}

describe('Gemini', () => {
  it('envia a pergunta e devolve o conteúdo intacto, com os tokens cobrados', async () => {
    const content = {
      role: 'model',
      parts: [{ functionCall: { name: 'buscar', args: {} }, thoughtSignature: 'assinatura' }],
    }
    const { post, gemini } = answering({
      candidates: [{ content, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 4 },
    })
    expect(await gemini.generate(request)).toEqual({ content, tokens: { input: 10, output: 7 } })
    expect(post).toHaveBeenCalledWith(
      'gemini-3.5-flash-lite:generateContent',
      expect.objectContaining({
        contents: request.contents,
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        generationConfig: { maxOutputTokens: 100, thinkingConfig: { thinkingLevel: 'LOW' } },
      }),
    )
  })

  it('aceita resposta bloqueada, sem conteúdo nem uso', async () => {
    const { gemini } = answering({ promptFeedback: { blockReason: 'SAFETY' } })
    expect(await gemini.generate(request)).toEqual({ content: null, tokens: null })
  })

  it('recusa vetor com tamanho inesperado', async () => {
    const { gemini } = answering({ embedding: { values: [1, 2] } })
    await expect(gemini.embed('texto')).rejects.toBeInstanceOf(ProviderError)
  })

  it.each([
    [{ response: { status: 403 }, message: 'texto privado' }, true, 'http_403'],
    [new Error('texto privado'), false, 'network'],
  ])('não repassa a mensagem do erro', async (cause, refused, reason) => {
    const gemini = createGemini(() => Promise.reject(cause))
    const error = await gemini.generate(request).catch((caught: unknown) => caught)
    expect(error).toMatchObject({ refused, reason, message: reason })
  })
})

it('sem orçamento válido o recurso fica desativado, e o teto do contrato vale', () => {
  for (const value of [undefined, '', '0', '-1', 'abc']) expect(monthlyMicros(value)).toBe(0)
  expect(monthlyMicros('2.5')).toBe(2_500_000)
  expect(monthlyMicros('50')).toBe(5_000_000)
})
