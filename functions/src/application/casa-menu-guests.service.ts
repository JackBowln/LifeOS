import {
  CASA_MENU_GUESTS_MAX,
  INVITE_EMAILS_PER_DAY,
  INVITE_TTL_DAYS,
  type CasaMenuGuest,
  type CasaMenuGuestView,
  type ManageMenuGuestsInput,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { hashInviteToken } from '../domain/invites'
import { canManageMembers } from '../domain/roles'
import type { Mailer } from './casa-menu.service'
import type { InviteEmailStore } from './emails.service'

export type StoredGuest = CasaMenuGuest & { token: string }

export interface MenuGuestStore extends Pick<InviteEmailStore, 'reserveInvite' | 'releaseInvite'> {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  guests(workspaceId: string): Promise<StoredGuest[]>
  guest(token: string): Promise<CasaMenuGuest | null>
  /** Grava se o endereço ainda não está no espaço; senão, devolve o que já existe. */
  addGuest(guest: StoredGuest): Promise<StoredGuest>
  /** Falso se o registro não existe mais. */
  answer(token: string, state: CasaMenuGuest['state'], at: string): Promise<boolean>
  removeGuest(token: string): Promise<void>
}

/** Convite sem resposta vale 7 dias; depois, o endereço é apagado. */
export const isExpiredGuest = (guest: CasaMenuGuest, now: Date): boolean =>
  guest.state === 'invited' && Date.parse(guest.invitedAt) + INVITE_TTL_DAYS * 86_400_000 <= +now

export const guestLink = (appUrl: string, token: string): string =>
  `${appUrl}/cardapio-email#${token}`

/** Texto fixo: nada que o dono do espaço escreva vai a quem ainda não aceitou. */
export function guestInviteEmail(from: string, link: string) {
  return {
    subject: 'Quer receber o cardápio da semana por e-mail?',
    text: [
      `${from} quer enviar a você, por e-mail, o cardápio da semana da casa, feito no LifeOS. Não é preciso ter conta.`,
      `Para aceitar ou recusar, abra:\n${link}`,
      `Se você não fizer nada, não recebe o cardápio, e o seu endereço é apagado depois de ${INVITE_TTL_DAYS} dias.`,
    ].join('\n\n'),
  }
}

export function createMenuGuestService(deps: {
  store: MenuGuestStore
  mailer: Mailer
  now: () => Date
  appUrl: string
  newToken: () => string
}) {
  const { store, mailer, now, appUrl, newToken } = deps

  /** O token não sai daqui: com ele, outra pessoa confirmaria no lugar do dono do endereço. */
  async function list(workspaceId: string): Promise<CasaMenuGuestView[]> {
    const guests = await store.guests(workspaceId)
    return guests
      .filter((guest) => !isExpiredGuest(guest, now()))
      .map(({ email, state }) => ({ email, state }))
      .sort((a, b) => a.email.localeCompare(b.email))
  }

  async function add(
    workspaceId: string,
    email: string,
    caller: { uid: string; email: string | undefined; emailVerified: boolean },
  ): Promise<void> {
    if (!caller.email || !caller.emailVerified) throw new DomainError('mail.sender_unverified')
    if (!mailer.configured) throw new DomainError('mail.not_configured')
    const current = await store.guests(workspaceId)
    const expired = current.filter((guest) => isExpiredGuest(guest, now()))
    await Promise.all(expired.map(({ token }) => store.removeGuest(token)))
    const active = current.filter((guest) => guest.state !== 'left' && !expired.includes(guest))
    if (active.length >= CASA_MENU_GUESTS_MAX && !active.some((guest) => guest.email === email))
      throw new DomainError('casa.guests_full')

    const at = now()
    const guest = await store.addGuest({
      token: newToken(),
      workspaceId,
      email,
      state: 'invited',
      invitedAt: at.toISOString(),
      answeredAt: null,
      schemaVersion: 1,
    })
    if (guest.state === 'left') throw new DomainError('casa.guest_left')
    if (guest.state === 'confirmed') return
    // Convite ainda sem resposta: repetir o pedido reenvia o mesmo link.
    const id = hashInviteToken(guest.token)
    const day = at.toISOString().slice(0, 10)
    if (!(await store.reserveInvite(caller.uid, day, id, INVITE_EMAILS_PER_DAY))) {
      if (guest.invitedAt === at.toISOString()) await store.removeGuest(guest.token)
      throw new DomainError('mail.quota_exceeded')
    }
    try {
      await mailer.send(
        { to: [email], ...guestInviteEmail(caller.email, guestLink(appUrl, guest.token)) },
        `cardapio-convite/${id}`,
      )
    } catch (error) {
      // Recusa certa: ninguém recebeu, e o endereço não fica guardado. Na dúvida, fica.
      if (error instanceof DomainError) {
        await store.releaseInvite(caller.uid, day, id)
        await store.removeGuest(guest.token)
      }
      throw error
    }
  }

  return {
    async manage(
      { workspaceId, add: email, remove }: ManageMenuGuestsInput,
      caller: { uid: string; email: string | undefined; emailVerified: boolean },
    ): Promise<{ guests: CasaMenuGuestView[] }> {
      if (!canManageMembers(await store.role(workspaceId, caller.uid)))
        throw new DomainError('space.forbidden')
      if (email) await add(workspaceId, email, caller)
      if (remove) {
        const guest = (await store.guests(workspaceId)).find((entry) => entry.email === remove)
        // Quem saiu continua marcado, para não ser convidado de novo.
        if (guest && guest.state !== 'left') await store.removeGuest(guest.token)
      }
      return { guests: await list(workspaceId) }
    },

    /** Sem conta: quem tem o token recebeu o e-mail. Sem `receive`, só diz a situação. */
    async choose(token: string, receive?: boolean): Promise<{ state: CasaMenuGuest['state'] }> {
      const guest = await store.guest(token)
      if (!guest || isExpiredGuest(guest, now())) throw new DomainError('casa.link_invalid')
      if (receive === undefined) return { state: guest.state }
      const state = receive ? 'confirmed' : 'left'
      if (state !== guest.state && !(await store.answer(token, state, now().toISOString())))
        throw new DomainError('casa.link_invalid')
      return { state }
    },
  }
}
