import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { onCall } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { SendInviteEmailInputSchema } from '@lifeos/contracts'
import { createDigestService, createInviteEmailService } from '../application/emails.service'
import { createDigestStore, createInviteEmailStore } from '../infrastructure/email-store'
import { RESEND_API_KEY } from '../infrastructure/integrations'
import { createResendMailer } from '../infrastructure/resend'
import { APP_URL, parseInput, REGION, requireCaller, run } from './callables'

/** Envia o link de um convite pendente ao endereço convidado (ADR-145). */
export const sendInviteEmail = onCall(
  { region: REGION, secrets: [RESEND_API_KEY], timeoutSeconds: 60 },
  (request) => {
    const caller = requireCaller(request)
    const input = parseInput(SendInviteEmailInputSchema, request.data)
    return run('sendInviteEmail', () =>
      createInviteEmailService({
        store: createInviteEmailStore(getFirestore()),
        mailer: createResendMailer(RESEND_API_KEY.value()),
        now: () => new Date(),
        appUrl: APP_URL,
      }).send(input, caller),
    )
  },
)

/** De hora em hora, envia o resumo a quem o ligou e está na hora escolhida (ADR-145). */
export const sendDailyDigests = onSchedule(
  { region: REGION, schedule: '0 * * * *', secrets: [RESEND_API_KEY], timeoutSeconds: 540 },
  async () => {
    const result = await createDigestService({
      store: createDigestStore(getFirestore(), getAuth()),
      mailer: createResendMailer(RESEND_API_KEY.value()),
      now: () => new Date(),
      appUrl: APP_URL,
    }).run()
    logger.info('emails.digest', result)
  },
)
