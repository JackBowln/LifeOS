import { describe, expect, it } from 'vitest'
import type { Invite } from '@lifeos/contracts'
import { DomainError } from './errors'
import {
  assertInviteAcceptable,
  generateInviteToken,
  hashEmail,
  hashInviteToken,
  inviteExpiry,
} from './invites'
import { canManageMembers, canRead, canWriteRecords } from './roles'

const NOW = new Date('2026-12-17T10:00:00.000Z')

function invite(overrides: Partial<Invite> = {}): Invite {
  return {
    workspaceId: 'ws-1',
    emailLower: 'rodrigo@example.com',
    role: 'editor',
    status: 'pending',
    createdBy: 'vinicius',
    createdAt: '2026-12-10T10:00:00.000Z',
    expiresAt: '2026-12-24T10:00:00.000Z',
    acceptedBy: null,
    acceptedAt: null,
    schemaVersion: 1,
    ...overrides,
  }
}

function codeOf(fn: () => void): string | undefined {
  try {
    fn()
  } catch (error) {
    return error instanceof DomainError ? error.code : 'outro'
  }
  return undefined
}

describe('papéis', () => {
  it('matriz de permissões: leitura, escrita de registros e gestão de membros', () => {
    expect(canRead(null)).toBe(false)
    expect(canRead('viewer')).toBe(true)

    expect(canWriteRecords('viewer')).toBe(false)
    expect(canWriteRecords('editor')).toBe(true)
    expect(canWriteRecords('owner')).toBe(true)
    expect(canWriteRecords(null)).toBe(false)

    expect(canManageMembers('editor')).toBe(false)
    expect(canManageMembers('owner')).toBe(true)
  })
})

describe('convites', () => {
  it('token tem 32 bytes em base64url e é diferente a cada chamada', () => {
    const a = generateInviteToken()
    const b = generateInviteToken()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(a).not.toBe(b)
  })

  it('hash do token é determinístico, em hexadecimal, e não revela o token', () => {
    const token = generateInviteToken()
    expect(hashInviteToken(token)).toBe(hashInviteToken(token))
    expect(hashInviteToken(token)).toMatch(/^[a-f0-9]{64}$/)
    expect(hashInviteToken(token)).not.toContain(token)
  })

  it('hash de e-mail não contém o endereço', () => {
    expect(hashEmail('rodrigo@example.com')).not.toContain('rodrigo')
  })

  it('validade padrão é de 7 dias', () => {
    const expires = inviteExpiry(NOW)
    expect(expires.getTime() - NOW.getTime()).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it('aceita convite pendente, verificado e do mesmo e-mail', () => {
    expect(() =>
      assertInviteAcceptable(invite(), {
        now: NOW,
        authEmail: 'Rodrigo@Example.com',
        emailVerified: true,
      }),
    ).not.toThrow()
  })

  it('verifica as condições na ordem: estado, validade, e-mail verificado, e-mail igual', () => {
    const verified = { now: NOW, authEmail: 'rodrigo@example.com', emailVerified: true }
    expect(codeOf(() => assertInviteAcceptable(invite({ status: 'revoked' }), verified))).toBe(
      'invite.revoked',
    )
    expect(codeOf(() => assertInviteAcceptable(invite({ status: 'accepted' }), verified))).toBe(
      'invite.already_used',
    )
    expect(
      codeOf(() => assertInviteAcceptable(invite({ expiresAt: NOW.toISOString() }), verified)),
    ).toBe('invite.expired')
    expect(
      codeOf(() => assertInviteAcceptable(invite(), { ...verified, emailVerified: false })),
    ).toBe('invite.email_unverified')
    expect(
      codeOf(() =>
        assertInviteAcceptable(invite(), { ...verified, authEmail: 'outra@example.com' }),
      ),
    ).toBe('invite.email_mismatch')
    expect(
      codeOf(() => assertInviteAcceptable(invite(), { ...verified, authEmail: undefined })),
    ).toBe('invite.email_mismatch')
  })
})
