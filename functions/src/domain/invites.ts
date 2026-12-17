import { createHash, randomBytes } from 'node:crypto'
import { INVITE_TTL_DAYS, type Invite } from '@lifeos/contracts'
import { DomainError } from './errors'

const DAY_MS = 24 * 60 * 60 * 1000

/** Token de uso único: 32 bytes aleatórios em base64url (43 caracteres). */
export function generateInviteToken(): string {
  return randomBytes(32).toString('base64url')
}

/** O banco guarda apenas o SHA-256 do token; o token em claro existe só na resposta. */
export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** Hash de e-mail para auditoria: permite correlacionar eventos sem expor o endereço. */
export function hashEmail(emailLower: string): string {
  return createHash('sha256').update(emailLower, 'utf8').digest('hex')
}

export function inviteExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITE_TTL_DAYS * DAY_MS)
}

export interface AcceptanceContext {
  now: Date
  authEmail: string | undefined
  emailVerified: boolean
}

/**
 * Verifica se um convite pode ser aceito agora. Ordem das checagens importa:
 * estado terminal primeiro, depois validade, depois vínculo com o e-mail verificado.
 */
export function assertInviteAcceptable(invite: Invite, ctx: AcceptanceContext): void {
  if (invite.status === 'revoked') throw new DomainError('invite.revoked')
  if (invite.status === 'accepted') throw new DomainError('invite.already_used')
  if (new Date(invite.expiresAt).getTime() <= ctx.now.getTime()) {
    throw new DomainError('invite.expired')
  }
  if (!ctx.emailVerified) throw new DomainError('invite.email_unverified')
  if (!ctx.authEmail || ctx.authEmail.trim().toLowerCase() !== invite.emailLower) {
    throw new DomainError('invite.email_mismatch')
  }
}
