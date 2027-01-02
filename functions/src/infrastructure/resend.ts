import type { Mailer } from '../application/casa-menu.service'
import { DomainError } from '../domain/errors'

/** Remetente de teste do Resend: só entrega ao dono da conta. Troque por MAIL_FROM com domínio próprio. */
const TEST_FROM = 'LifeOS <onboarding@resend.dev>'

export function createResendMailer(apiKey: string, request: typeof fetch = fetch): Mailer {
  return {
    configured: apiKey !== '',
    async send({ to, subject, text, footers }, key) {
      const from = process.env.MAIL_FROM || TEST_FROM
      // Um e-mail por pessoa, para ninguém ver o endereço dos outros.
      const response = await request('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
        },
        body: JSON.stringify(
          to.map((address) => {
            const footer = footers?.get(address)
            return { from, to: address, subject, text: footer ? `${text}\n\n${footer}` : text }
          }),
        ),
        signal: AbortSignal.timeout(20_000),
      })
      if (response.ok) return
      // O corpo do erro pode citar endereços: não vai para o log nem para a tela.
      if (response.status === 401) throw new DomainError('mail.not_configured')
      if (response.status === 429) throw new DomainError('mail.quota_exceeded')
      if (response.status < 500) throw new DomainError('mail.refused')
      throw new Error(`resend.error.${response.status}`)
    },
  }
}
