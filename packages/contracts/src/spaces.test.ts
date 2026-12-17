import { describe, expect, it } from 'vitest'
import {
  AcceptInviteInputSchema,
  CreateInviteInputSchema,
  EmailSchema,
  InvitableRoleSchema,
  InviteIdSchema,
  InviteTokenSchema,
  WorkspaceNameSchema,
  WorkspaceRoleSchema,
} from './index'

describe('EmailSchema', () => {
  it('normaliza para minúsculas e remove espaços', () => {
    expect(EmailSchema.parse('  Rodrigo@Example.COM ')).toBe('rodrigo@example.com')
  })

  it('rejeita textos que não são e-mail', () => {
    expect(EmailSchema.safeParse('sem-arroba').success).toBe(false)
  })
})

describe('papéis', () => {
  it('owner é um papel válido de membro, mas nunca convidável', () => {
    expect(WorkspaceRoleSchema.safeParse('owner').success).toBe(true)
    expect(InvitableRoleSchema.safeParse('owner').success).toBe(false)
    expect(InvitableRoleSchema.safeParse('editor').success).toBe(true)
    expect(InvitableRoleSchema.safeParse('viewer').success).toBe(true)
  })

  it('convite não aceita papel de owner, mesmo que o cliente tente', () => {
    const result = CreateInviteInputSchema.safeParse({
      workspaceId: 'ws1',
      email: 'a@b.com',
      role: 'owner',
    })
    expect(result.success).toBe(false)
  })
})

describe('tokens e identificadores de convite', () => {
  it('aceita token base64url de 43 caracteres e rejeita outros formatos', () => {
    expect(AcceptInviteInputSchema.safeParse({ token: 'a'.repeat(43) }).success).toBe(true)
    expect(AcceptInviteInputSchema.safeParse({ token: 'curto' }).success).toBe(false)
    expect(InviteTokenSchema.safeParse('a'.repeat(42) + '+').success).toBe(false)
  })

  it('identificador de convite é um SHA-256 em hexadecimal minúsculo', () => {
    expect(InviteIdSchema.safeParse('a'.repeat(64)).success).toBe(true)
    expect(InviteIdSchema.safeParse('A'.repeat(64)).success).toBe(false)
  })
})

describe('nome de espaço', () => {
  it('remove espaços extras e exige entre 2 e 60 caracteres', () => {
    expect(WorkspaceNameSchema.parse('  Família  ')).toBe('Família')
    expect(WorkspaceNameSchema.safeParse('a').success).toBe(false)
    expect(WorkspaceNameSchema.safeParse('x'.repeat(61)).success).toBe(false)
  })
})
