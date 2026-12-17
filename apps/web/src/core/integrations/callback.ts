import {
  CompleteIntegrationInputSchema,
  INTEGRATION_PROVIDERS,
  type CompleteIntegrationInput,
  type IntegrationProvider,
} from '@lifeos/contracts'

export function isIntegrationProvider(value: string): value is IntegrationProvider {
  return (INTEGRATION_PROVIDERS as readonly string[]).includes(value)
}

export type CallbackParse =
  { ok: true; input: CompleteIntegrationInput } | { ok: false; message: string }

/**
 * Traduz os parâmetros da URL de retorno para a entrada da função de conclusão. Se o serviço
 * devolveu erro (ex.: o usuário recusou), a mensagem explica e nada é enviado ao backend.
 */
export function callbackInput(
  provider: IntegrationProvider,
  query: Record<string, string | undefined>,
): CallbackParse {
  if (query['error']) {
    return {
      ok: false,
      message: 'Você não confirmou a conexão no serviço. Nada foi conectado.',
    }
  }
  const candidate =
    provider === 'spotify'
      ? { provider, code: query['code'], state: query['state'] }
      : provider === 'lastfm'
        ? { provider, token: query['token'] }
        : { provider, oauthToken: query['oauth_token'], oauthVerifier: query['oauth_verifier'] }
  const parsed = CompleteIntegrationInputSchema.safeParse(candidate)
  if (!parsed.success) {
    return { ok: false, message: 'O retorno do serviço veio incompleto. Tente conectar de novo.' }
  }
  return { ok: true, input: parsed.data }
}
