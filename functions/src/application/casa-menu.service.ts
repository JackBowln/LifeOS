import {
  CASA_MENU_SENDS_PER_DAY,
  CASA_WEEKDAYS,
  menuDates,
  type CasaMenu,
  type CasaMenuSend,
  type SendMenuInput,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { guestLink } from './casa-menu-guests.service'

/** Portas: o Firestore e o Resend implementam; os testes usam falsos. */
export interface CasaMenuStore {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  menu(workspaceId: string, weekStart: string): Promise<CasaMenu | null>
  /** E-mails confirmados dos membros que aceitaram receber o cardápio. */
  memberEmails(workspaceId: string): Promise<string[]>
  /** Pessoas sem conta que confirmaram o próprio endereço, com o token do link de saída. */
  confirmedGuests(workspaceId: string): Promise<{ email: string; token: string }[]>
  /**
   * Reserva o envio, de forma atômica. Se o id já existe, devolve o que está gravado; se `cap`
   * envios já foram pedidos desde `since`, devolve nulo.
   */
  reserveSend(send: CasaMenuSend, since: string, cap: number): Promise<CasaMenuSend | null>
  finishSend(send: CasaMenuSend): Promise<void>
  cancelSend(send: CasaMenuSend): Promise<void>
}

export interface Mailer {
  configured: boolean
  /**
   * Um e-mail para cada endereço; repetir a mesma chave não envia de novo. Lança
   * `DomainError` quando o serviço recusa, e outro erro quando não se sabe se enviou.
   */
  send(
    message: {
      to: string[]
      subject: string
      text: string
      /** Fim do texto só para um endereço, como o link de saída dele. */
      footers?: Map<string, string>
    },
    key: string,
  ): Promise<void>
}

const dayMonth = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`

/** Assunto e texto do e-mail, montados só com o que está gravado. */
export function menuEmail(menu: CasaMenu): { subject: string; text: string } {
  const dates = menuDates(menu.id)
  const days = menu.days.flatMap(({ dish, note }, index) =>
    dish || note
      ? [
          `${CASA_WEEKDAYS[index]} (${dayMonth(dates[index]!)}): ${[dish, note].filter(Boolean).join(' — ')}`,
        ]
      : [],
  )
  const subject = `Cardápio da semana (${dayMonth(dates[0]!)} a ${dayMonth(dates[6]!)})`
  const sections = [
    [subject],
    days,
    menu.ingredients && ['Ingredientes', menu.ingredients],
    menu.prep && ['Preparações que podem ser adiantadas', menu.prep],
  ]
  return {
    subject,
    text: sections
      .flatMap((lines) => (lines && lines.length > 0 ? [lines.join('\n')] : []))
      .join('\n\n'),
  }
}

export function createCasaMenuService(deps: {
  store: CasaMenuStore
  mailer: Mailer
  now: () => Date
  appUrl: string
}) {
  const { store, mailer, now, appUrl } = deps
  return {
    async send(
      { workspaceId, weekStart, requestId }: SendMenuInput,
      uid: string,
    ): Promise<{ recipients: number }> {
      const role = await store.role(workspaceId, uid)
      if (role === null || role === 'viewer') throw new DomainError('space.forbidden')
      if (!mailer.configured) throw new DomainError('mail.not_configured')
      const [menu, members, guests] = await Promise.all([
        store.menu(workspaceId, weekStart),
        store.memberEmails(workspaceId),
        store.confirmedGuests(workspaceId),
      ])
      const footers = new Map(
        guests.map(({ email, token }) => [
          email,
          `Você recebe o cardápio porque confirmou este endereço. Para sair da lista: ${guestLink(appUrl, token)}`,
        ]),
      )
      const to = [...new Set([...members, ...footers.keys()])]
      if (!menu) throw new DomainError('casa.menu_missing')
      if (to.length === 0) throw new DomainError('mail.no_recipients')

      const at = now()
      const reserved = await store.reserveSend(
        {
          id: requestId,
          workspaceId,
          weekStart,
          recipients: to.length,
          sentBy: uid,
          requestedAt: at.toISOString(),
          sentAt: null,
          schemaVersion: 1,
        },
        new Date(at.getTime() - 86_400_000).toISOString(),
        CASA_MENU_SENDS_PER_DAY,
      )
      if (!reserved) throw new DomainError('mail.quota_exceeded')
      if (reserved.sentAt) return { recipients: reserved.recipients }

      try {
        await mailer.send({ to, footers, ...menuEmail(menu) }, `${workspaceId}/${requestId}`)
      } catch (error) {
        // Recusa certa não gasta o limite. Na dúvida, a reserva fica, e repetir o pedido é seguro.
        if (error instanceof DomainError) await store.cancelSend(reserved)
        throw error
      }
      await store.finishSend({ ...reserved, recipients: to.length, sentAt: now().toISOString() })
      return { recipients: to.length }
    },
  }
}
