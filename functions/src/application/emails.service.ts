import {
  INVITE_EMAILS_PER_DAY,
  type Invite,
  type SendInviteEmailInput,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { assertInviteAcceptable, hashInviteToken } from '../domain/invites'
import { canManageMembers } from '../domain/roles'
import type { Mailer } from './casa-menu.service'

// ---------- Convite ----------

export interface InviteEmailStore {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  invite(inviteId: string): Promise<Invite | null>
  /** Conta o convite no dia de quem envia. Falso quando `cap` outros já foram enviados. */
  reserveInvite(uid: string, day: string, inviteId: string, cap: number): Promise<boolean>
  releaseInvite(uid: string, day: string, inviteId: string): Promise<void>
}

const ROLE_TEXT = { editor: 'editor (cria e altera registros)', viewer: 'leitor (só visualiza)' }

/** Texto fixo, sem o nome do espaço: ele é livre e viraria um recado a qualquer endereço. */
export function inviteEmail(invite: Invite, from: string, link: string) {
  const [year, month, day] = invite.expiresAt.slice(0, 10).split('-')
  return {
    subject: 'Convite para um espaço no LifeOS',
    text: [
      `${from} convidou você para um espaço compartilhado no LifeOS, como ${ROLE_TEXT[invite.role]}.`,
      `Para aceitar, abra o link e entre com este mesmo e-mail:\n${link}`,
      `O convite vale até ${day}/${month}/${year} e funciona uma única vez. Se você não o esperava, ignore esta mensagem.`,
    ].join('\n\n'),
  }
}

export function createInviteEmailService(deps: {
  store: InviteEmailStore
  mailer: Mailer
  now: () => Date
  appUrl: string
}) {
  const { store, mailer, now, appUrl } = deps
  return {
    async send(
      { workspaceId, token }: SendInviteEmailInput,
      caller: { uid: string; email: string | undefined; emailVerified: boolean },
    ): Promise<{ sent: true }> {
      if (!canManageMembers(await store.role(workspaceId, caller.uid)))
        throw new DomainError('space.forbidden')
      if (!caller.email || !caller.emailVerified) throw new DomainError('mail.sender_unverified')
      if (!mailer.configured) throw new DomainError('mail.not_configured')

      const inviteId = hashInviteToken(token)
      const invite = await store.invite(inviteId)
      if (invite?.workspaceId !== workspaceId) throw new DomainError('invite.invalid')
      const at = now()
      assertInviteAcceptable(invite, {
        now: at,
        authEmail: invite.emailLower,
        emailVerified: true,
      })

      const day = at.toISOString().slice(0, 10)
      if (!(await store.reserveInvite(caller.uid, day, inviteId, INVITE_EMAILS_PER_DAY)))
        throw new DomainError('mail.quota_exceeded')
      try {
        // Mesma chave e mesmo texto: repetir depois de uma dúvida não entrega duas vezes.
        await mailer.send(
          {
            to: [invite.emailLower],
            ...inviteEmail(invite, caller.email, `${appUrl}/convite/${token}`),
          },
          `convite/${inviteId}`,
        )
      } catch (error) {
        if (error instanceof DomainError) await store.releaseInvite(caller.uid, day, inviteId)
        throw error
      }
      return { sent: true }
    },
  }
}

// ---------- Resumo diário ----------

export interface DigestCounts {
  overdue: number
  today: number
  tomorrow: number
  documents: number
}

export interface DigestStore {
  /** Quem ligou o resumo, com a hora escolhida. */
  subscribers(): Promise<{ uid: string; hour: number }[]>
  timeZone(uid: string): Promise<string>
  /** E-mail confirmado de uma conta ativa. */
  email(uid: string): Promise<string | null>
  /** Reserva o dia, de forma atômica. Falso quando ele já foi reservado. */
  reserveDay(uid: string, day: string): Promise<boolean>
  releaseDay(uid: string): Promise<void>
  /** Regras de aviso desativadas pela pessoa contam como zero. */
  counts(uid: string, today: string): Promise<DigestCounts>
}

/** Horas seguidas em que uma falha ainda é tentada de novo. Depois, o resumo do dia é pulado. */
const RETRY_HOURS = 3

/** Data e hora civis de um instante no fuso dado. */
export function localClock(at: Date, timeZone: string): { day: string; hour: number } {
  // O formato sueco é o ISO: "2026-12-28 08:00".
  const text = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(at)
  return { day: text.slice(0, 10), hour: Number(text.slice(11, 13)) }
}

/** Só contagens: os títulos ficam no app. Nulo quando não há nada a avisar. */
export function digestEmail(counts: DigestCounts, day: string, appUrl: string) {
  const line = (count: number, one: string, many: string) =>
    count > 0 ? [`${count} ${count === 1 ? one : many}`] : []
  const lines = [
    ...line(counts.overdue, 'tarefa atrasada', 'tarefas atrasadas'),
    ...line(counts.today, 'tarefa para hoje', 'tarefas para hoje'),
    ...line(counts.tomorrow, 'tarefa para amanhã', 'tarefas para amanhã'),
    ...line(
      counts.documents,
      'documento vencido ou perto do vencimento',
      'documentos vencidos ou perto do vencimento',
    ),
  ]
  if (lines.length === 0) return null
  return {
    subject: `Seu resumo de ${day.slice(8, 10)}/${day.slice(5, 7)}`,
    text: [
      lines.join('\n'),
      `Abrir o LifeOS: ${appUrl}/hoje`,
      `Você recebe este resumo porque o ligou. Para desligar: ${appUrl}/configuracoes?grupo=emails`,
    ].join('\n\n'),
  }
}

export function createDigestService(deps: {
  store: DigestStore
  mailer: Mailer
  now: () => Date
  appUrl: string
}) {
  const { store, mailer, now, appUrl } = deps

  async function sendTo(uid: string, hour: number): Promise<boolean> {
    const clock = localClock(now(), await store.timeZone(uid))
    if (clock.hour < hour || clock.hour >= hour + RETRY_HOURS) return false
    const to = await store.email(uid)
    if (!to || !(await store.reserveDay(uid, clock.day))) return false
    let sending = false
    try {
      const message = digestEmail(await store.counts(uid, clock.day), clock.day, appUrl)
      if (!message) return false
      sending = true
      await mailer.send({ to: [to], ...message }, `resumo/${uid}/${clock.day}`)
      return true
    } catch (error) {
      // Sem resposta do serviço, o e-mail pode ter saído: o dia fica reservado, para não repetir.
      if (!sending || error instanceof DomainError) await store.releaseDay(uid)
      throw error
    }
  }

  return {
    /** A falha de uma pessoa não impede as demais. */
    async run(): Promise<{ sent: number; failed: number }> {
      const result = { sent: 0, failed: 0 }
      if (!mailer.configured) return result
      // shortcut: uma pessoa por vez, enviar em paralelo se o resumo passar de centenas de contas.
      for (const { uid, hour } of await store.subscribers()) {
        try {
          if (await sendTo(uid, hour)) result.sent += 1
        } catch {
          result.failed += 1
        }
      }
      return result
    },
  }
}
