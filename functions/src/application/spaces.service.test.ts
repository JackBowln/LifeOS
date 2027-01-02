import { describe, expect, it } from 'vitest'
import { DomainError } from '../domain/errors'
import { generateInviteToken, hashInviteToken } from '../domain/invites'
import {
  createMemoryState,
  createMemoryStore,
  type MemoryState,
} from '../infrastructure/memory-store'
import {
  AUDIT_PAGE,
  createSpaceService,
  MAX_OWNED_SHARED_SPACES,
  MAX_PENDING_INVITES,
  personalWorkspaceId,
  type SpaceService,
} from './spaces.service'

const OWNER = 'vinicius'
const RODRIGO = 'rodrigo'
const RODRIGO_EMAIL = 'rodrigo@example.com'

interface Harness {
  service: SpaceService
  state: MemoryState
  advanceDays: (days: number) => void
}

function harness(): Harness {
  let now = new Date('2026-12-17T10:00:00.000Z')
  let counter = 0
  const state = createMemoryState()
  const service = createSpaceService({
    store: createMemoryStore(state),
    now: () => now,
    newWorkspaceId: () => `ws-${++counter}`,
    newToken: generateInviteToken,
  })
  return {
    service,
    state,
    advanceDays: (days) => {
      now = new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
    },
  }
}

/** Erro de domínio esperado: devolve o código para asserção. */
async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof DomainError) return error.code
    throw error
  }
  throw new Error('esperava erro de domínio, mas a operação foi aceita')
}

async function sharedSpaceWithOwner(h: Harness): Promise<string> {
  const { workspaceId } = await h.service.createSharedSpace({ uid: OWNER, name: 'Família' })
  return workspaceId
}

/** Convida e aceita, deixando o usuário como membro com o papel informado. */
async function joinAs(h: Harness, workspaceId: string, role: 'editor' | 'viewer', uid = RODRIGO) {
  const invite = await h.service.createInvite({
    actorUid: OWNER,
    workspaceId,
    email: RODRIGO_EMAIL,
    role,
  })
  return h.service.acceptInvite({
    uid,
    authEmail: RODRIGO_EMAIL,
    emailVerified: true,
    token: invite.token,
  })
}

describe('espaço pessoal', () => {
  it('é criado uma vez e a segunda chamada é idempotente', async () => {
    const h = harness()
    const first = await h.service.ensurePersonalSpace({ uid: OWNER })
    const second = await h.service.ensurePersonalSpace({ uid: OWNER })

    expect(first).toEqual({ workspaceId: personalWorkspaceId(OWNER), created: true })
    expect(second).toEqual({ workspaceId: personalWorkspaceId(OWNER), created: false })
    expect(h.state.members.size).toBe(1)
    expect(h.state.memberships.size).toBe(1)
  })

  it('rejeita identificadores de usuário que não são seguros como ID', async () => {
    const h = harness()
    await expect(h.service.ensurePersonalSpace({ uid: 'ab/cd' })).rejects.toThrow()
  })

  it('não aceita convite nem permite sair', async () => {
    const h = harness()
    const { workspaceId } = await h.service.ensurePersonalSpace({ uid: OWNER })
    expect(
      await codeOf(
        h.service.createInvite({
          actorUid: OWNER,
          workspaceId,
          email: RODRIGO_EMAIL,
          role: 'viewer',
        }),
      ),
    ).toBe('space.personal_locked')
    expect(await codeOf(h.service.leaveSpace({ uid: OWNER, workspaceId }))).toBe(
      'space.personal_locked',
    )
  })
})

describe('criação de convites', () => {
  it('owner convida; o token aparece só na resposta e o banco guarda apenas o hash', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const invite = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: RODRIGO_EMAIL,
      role: 'editor',
    })

    expect(invite.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(invite.inviteId).toBe(hashInviteToken(invite.token))
    expect(h.state.invites.has(invite.inviteId)).toBe(true)
    expect(JSON.stringify([...h.state.invites.entries()])).not.toContain(invite.token)
  })

  it('editor e viewer não podem convidar', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    expect(
      await codeOf(
        h.service.createInvite({
          actorUid: RODRIGO,
          workspaceId,
          email: 'x@example.com',
          role: 'viewer',
        }),
      ),
    ).toBe('space.forbidden')
  })

  it('pessoa sem papel no espaço não pode convidar', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    expect(
      await codeOf(
        h.service.createInvite({
          actorUid: 'intruso',
          workspaceId,
          email: 'x@example.com',
          role: 'viewer',
        }),
      ),
    ).toBe('space.forbidden')
  })

  it('convite de espaço inexistente retorna não encontrado', async () => {
    const h = harness()
    expect(
      await codeOf(
        h.service.createInvite({
          actorUid: OWNER,
          workspaceId: 'nao-existe',
          email: RODRIGO_EMAIL,
          role: 'viewer',
        }),
      ),
    ).toBe('space.not_found')
  })

  it('auditoria registra o convite sem expor o e-mail', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: RODRIGO_EMAIL,
      role: 'viewer',
    })
    const serialized = JSON.stringify(h.state.audit)
    expect(serialized).toContain('invite.created')
    expect(serialized).not.toContain(RODRIGO_EMAIL)
  })
})

describe('aceite de convites', () => {
  it('cria membro com o papel convidado e o índice do usuário', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const result = await joinAs(h, workspaceId, 'viewer')

    expect(result).toEqual({ workspaceId, role: 'viewer', alreadyMember: false, casaLinked: false })
    expect(await h.service.getRole({ uid: RODRIGO, workspaceId })).toBe('viewer')
    expect(h.state.memberships.get(`${RODRIGO}/${workspaceId}`)?.role).toBe('viewer')
  })

  it('é de uso único', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const invite = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: RODRIGO_EMAIL,
      role: 'viewer',
    })
    await h.service.acceptInvite({
      uid: RODRIGO,
      authEmail: RODRIGO_EMAIL,
      emailVerified: true,
      token: invite.token,
    })
    expect(
      await codeOf(
        h.service.acceptInvite({
          uid: RODRIGO,
          authEmail: RODRIGO_EMAIL,
          emailVerified: true,
          token: invite.token,
        }),
      ),
    ).toBe('invite.already_used')
  })

  it('expira após 7 dias', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const invite = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: RODRIGO_EMAIL,
      role: 'viewer',
    })
    h.advanceDays(8)
    expect(
      await codeOf(
        h.service.acceptInvite({
          uid: RODRIGO,
          authEmail: RODRIGO_EMAIL,
          emailVerified: true,
          token: invite.token,
        }),
      ),
    ).toBe('invite.expired')
  })

  it('só aceita com o e-mail do convite e com e-mail verificado', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const invite = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: RODRIGO_EMAIL,
      role: 'viewer',
    })

    expect(
      await codeOf(
        h.service.acceptInvite({
          uid: 'outra',
          authEmail: 'outra@example.com',
          emailVerified: true,
          token: invite.token,
        }),
      ),
    ).toBe('invite.email_mismatch')
    expect(
      await codeOf(
        h.service.acceptInvite({
          uid: RODRIGO,
          authEmail: RODRIGO_EMAIL,
          emailVerified: false,
          token: invite.token,
        }),
      ),
    ).toBe('invite.email_unverified')
    expect(h.state.members.has(`${workspaceId}/${RODRIGO}`)).toBe(false)
  })

  it('token desconhecido não revela nada além de "inválido"', async () => {
    const h = harness()
    expect(
      await codeOf(
        h.service.acceptInvite({
          uid: RODRIGO,
          authEmail: RODRIGO_EMAIL,
          emailVerified: true,
          token: generateInviteToken(),
        }),
      ),
    ).toBe('invite.invalid')
  })

  it('quem já é membro mantém o papel atual', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'viewer')
    const second = await joinAs(h, workspaceId, 'editor')
    expect(second).toEqual({ workspaceId, role: 'viewer', alreadyMember: true, casaLinked: false })
  })
})

describe('revogação de convites', () => {
  it(`limita a ${MAX_PENDING_INVITES} convites válidos por espaço; revogar ou expirar libera vaga`, async () => {
    const h = harness()
    const { workspaceId } = await h.service.createSharedSpace({ uid: OWNER, name: 'Casa' })
    const sent: { inviteId: string }[] = []
    for (let i = 0; i < MAX_PENDING_INVITES; i++) {
      sent.push(
        await h.service.createInvite({
          actorUid: OWNER,
          workspaceId,
          email: `pessoa${i}@example.com`,
          role: 'viewer',
        }),
      )
    }
    const extra = {
      actorUid: OWNER,
      workspaceId,
      email: 'excedente@example.com',
      role: 'viewer' as const,
    }
    expect(await codeOf(h.service.createInvite(extra))).toBe('invite.limit_reached')

    await h.service.revokeInvite({ actorUid: OWNER, workspaceId, inviteId: sent[0]!.inviteId })
    await h.service.createInvite(extra)

    h.advanceDays(30)
    await h.service.createInvite({ ...extra, email: 'depois@example.com' })
  })

  it('owner revoga convite pendente e ele deixa de funcionar', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const invite = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: RODRIGO_EMAIL,
      role: 'editor',
    })
    await h.service.revokeInvite({ actorUid: OWNER, workspaceId, inviteId: invite.inviteId })
    expect(
      await codeOf(
        h.service.acceptInvite({
          uid: RODRIGO,
          authEmail: RODRIGO_EMAIL,
          emailVerified: true,
          token: invite.token,
        }),
      ),
    ).toBe('invite.revoked')
  })

  it('não é possível revogar convite de outro espaço', async () => {
    const h = harness()
    const workspaceA = await sharedSpaceWithOwner(h)
    const workspaceB = (await h.service.createSharedSpace({ uid: OWNER, name: 'Outro' }))
      .workspaceId
    const invite = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId: workspaceA,
      email: RODRIGO_EMAIL,
      role: 'viewer',
    })
    expect(
      await codeOf(
        h.service.revokeInvite({
          actorUid: OWNER,
          workspaceId: workspaceB,
          inviteId: invite.inviteId,
        }),
      ),
    ).toBe('invite.invalid')
  })

  it('editor não revoga convites', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    const invite = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: 'x@example.com',
      role: 'viewer',
    })
    expect(
      await codeOf(
        h.service.revokeInvite({ actorUid: RODRIGO, workspaceId, inviteId: invite.inviteId }),
      ),
    ).toBe('space.forbidden')
  })
})

describe('papéis e membros', () => {
  it('owner altera o papel de um membro e o índice acompanha', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    await h.service.changeMemberRole({
      actorUid: OWNER,
      workspaceId,
      targetUid: RODRIGO,
      role: 'viewer',
    })
    expect(await h.service.getRole({ uid: RODRIGO, workspaceId })).toBe('viewer')
    expect(h.state.memberships.get(`${RODRIGO}/${workspaceId}`)?.role).toBe('viewer')
  })

  it('ninguém altera o próprio papel nem o de outro owner', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    expect(
      await codeOf(
        h.service.changeMemberRole({
          actorUid: OWNER,
          workspaceId,
          targetUid: OWNER,
          role: 'viewer',
        }),
      ),
    ).toBe('space.invalid_target')
  })

  it('editor não altera papéis', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    expect(
      await codeOf(
        h.service.changeMemberRole({
          actorUid: RODRIGO,
          workspaceId,
          targetUid: OWNER,
          role: 'viewer',
        }),
      ),
    ).toBe('space.forbidden')
  })

  it('remover membro revoga o acesso imediatamente (leitura e índice)', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'viewer')
    await h.service.removeMember({ actorUid: OWNER, workspaceId, targetUid: RODRIGO })
    expect(await h.service.getRole({ uid: RODRIGO, workspaceId })).toBeNull()
    expect(h.state.memberships.has(`${RODRIGO}/${workspaceId}`)).toBe(false)
  })

  it('owner não remove a si mesmo nem outro owner', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    expect(
      await codeOf(h.service.removeMember({ actorUid: OWNER, workspaceId, targetUid: OWNER })),
    ).toBe('space.invalid_target')
  })

  it('viewer e editor podem sair; o owner não pode sair sem transferir a propriedade', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'viewer')
    await h.service.leaveSpace({ uid: RODRIGO, workspaceId })
    expect(await h.service.getRole({ uid: RODRIGO, workspaceId })).toBeNull()

    expect(await codeOf(h.service.leaveSpace({ uid: OWNER, workspaceId }))).toBe('space.last_owner')
  })

  it('sair ou ser removido apaga só as folgas da pessoa naquele espaço (LIFE-93)', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const keys = () => [...h.state.schedule.keys()].sort()
    const fill = () => {
      h.state.schedule.set(`${workspaceId}/r1`, RODRIGO)
      h.state.schedule.set(`${workspaceId}/r2`, RODRIGO)
      h.state.schedule.set(`${workspaceId}/v1`, OWNER)
      h.state.schedule.set('outro/r3', RODRIGO)
    }
    const kept = ['outro/r3', `${workspaceId}/v1`].sort()

    await joinAs(h, workspaceId, 'editor')
    fill()
    await h.service.leaveSpace({ uid: RODRIGO, workspaceId })
    expect(keys()).toEqual(kept)

    await joinAs(h, workspaceId, 'editor')
    fill()
    await h.service.removeMember({ actorUid: OWNER, workspaceId, targetUid: RODRIGO })
    expect(keys()).toEqual(kept)
  })

  it('quem não é membro não consegue sair', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    expect(await codeOf(h.service.leaveSpace({ uid: 'intruso', workspaceId }))).toBe(
      'space.not_found',
    )
  })
})

describe('cota de espaços compartilhados', () => {
  it(`permite até ${MAX_OWNED_SHARED_SPACES} espaços por dono`, async () => {
    const h = harness()
    for (let i = 0; i < MAX_OWNED_SHARED_SPACES; i++) {
      await h.service.createSharedSpace({ uid: OWNER, name: `Espaço ${i}` })
    }
    expect(await codeOf(h.service.createSharedSpace({ uid: OWNER, name: 'Excedente' }))).toBe(
      'space.quota_exceeded',
    )
  })

  it('o espaço pessoal não conta na cota', async () => {
    const h = harness()
    await h.service.ensurePersonalSpace({ uid: OWNER })
    for (let i = 0; i < MAX_OWNED_SHARED_SPACES; i++) {
      await h.service.createSharedSpace({ uid: OWNER, name: `Espaço ${i}` })
    }
    expect(h.state.workspaces.size).toBe(MAX_OWNED_SHARED_SPACES + 1)
  })
})

describe('transferir, excluir e listar convites (LIFE-51)', () => {
  const transfer = (h: Harness, workspaceId: string, actorUid: string, targetUid: string) =>
    h.service.transferSpace({ actorUid, workspaceId, targetUid })

  it('transfere a propriedade, e quem era dono vira editor e pode sair', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'viewer')
    await transfer(h, workspaceId, OWNER, RODRIGO)

    expect(h.state.workspaces.get(workspaceId)?.ownerUid).toBe(RODRIGO)
    expect(h.state.members.get(`${workspaceId}/${RODRIGO}`)?.role).toBe('owner')
    expect(h.state.memberships.get(`${RODRIGO}/${workspaceId}`)?.role).toBe('owner')
    expect(h.state.memberships.get(`${OWNER}/${workspaceId}`)?.role).toBe('editor')
    expect(h.state.audit.at(-1)).toMatchObject({ action: 'space.transferred', targetUid: RODRIGO })

    await h.service.leaveSpace({ uid: OWNER, workspaceId })
    expect(h.state.members.has(`${workspaceId}/${OWNER}`)).toBe(false)
    expect(await codeOf(h.service.leaveSpace({ uid: RODRIGO, workspaceId }))).toBe(
      'space.last_owner',
    )
  })

  it('recusa transferir sem ser dono, para si, para quem não é membro ou no espaço pessoal', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    expect(await codeOf(transfer(h, workspaceId, RODRIGO, RODRIGO))).toBe('space.forbidden')
    expect(await codeOf(transfer(h, workspaceId, OWNER, OWNER))).toBe('space.invalid_target')
    expect(await codeOf(transfer(h, workspaceId, OWNER, 'mallory'))).toBe('space.invalid_target')
    const personal = await h.service.ensurePersonalSpace({ uid: OWNER })
    expect(await codeOf(transfer(h, personal.workspaceId, OWNER, RODRIGO))).toBe(
      'space.personal_locked',
    )
    expect(h.state.workspaces.get(workspaceId)?.ownerUid).toBe(OWNER)
  })

  it('não passa da cota de quem recebe', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    for (let i = 0; i < MAX_OWNED_SHARED_SPACES; i++)
      await h.service.createSharedSpace({ uid: RODRIGO, name: `Espaço ${i}` })
    expect(await codeOf(transfer(h, workspaceId, OWNER, RODRIGO))).toBe('space.target_quota')
  })

  it('exclui para todos, com os convites, e só com o nome certo', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    const { token } = await h.service.createInvite({
      actorUid: OWNER,
      workspaceId,
      email: 'outra@example.com',
      role: 'viewer',
    })
    const remove = (uid: string, name: string) => h.service.deleteSpace({ uid, workspaceId, name })
    expect(await codeOf(remove(RODRIGO, 'Família'))).toBe('space.forbidden')
    expect(await codeOf(remove(OWNER, 'Familia'))).toBe('space.name_mismatch')
    expect(h.state.members.size).toBe(2)

    await remove(OWNER, 'Família')
    for (const map of [h.state.workspaces, h.state.members, h.state.memberships, h.state.invites])
      expect(map.size).toBe(0)
    const late = { uid: 'x', authEmail: 'outra@example.com', emailVerified: true, token }
    expect(await codeOf(h.service.acceptInvite(late))).toBe('invite.invalid')
  })

  it('se apagar os dados falhar, os outros já saíram e o dono consegue repetir', async () => {
    const state = createMemoryState()
    const store = createMemoryStore(state)
    let fail = true
    const service = createSpaceService({
      store: {
        ...store,
        async purge(id) {
          if (fail) throw new Error('sem resposta')
          await store.purge(id)
        },
      },
      now: () => new Date('2027-01-01T10:00:00.000Z'),
      newWorkspaceId: () => 'ws-1',
      newToken: generateInviteToken,
    })
    const h: Harness = { service, state, advanceDays: () => {} }
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    const remove = () => service.deleteSpace({ uid: OWNER, workspaceId, name: 'Família' })
    await expect(remove()).rejects.toThrow('sem resposta')
    expect([...state.members.keys()]).toEqual([`${workspaceId}/${OWNER}`])
    fail = false
    await remove()
    expect(state.workspaces.size).toBe(0)
  })

  it('o espaço pessoal não é excluído', async () => {
    const h = harness()
    const { workspaceId } = await h.service.ensurePersonalSpace({ uid: OWNER })
    expect(await codeOf(h.service.deleteSpace({ uid: OWNER, workspaceId, name: 'Pessoal' }))).toBe(
      'space.personal_locked',
    )
  })

  it('lista só ao dono os convites válidos, e só os e-mails que ele mesmo convidou', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const invite = (email: string) =>
      h.service.createInvite({ actorUid: OWNER, workspaceId, email, role: 'viewer' })
    await invite('vencido@example.com')
    h.advanceDays(8)
    await joinAs(h, workspaceId, 'editor')
    const revoked = await invite('revogado@example.com')
    await h.service.revokeInvite({ actorUid: OWNER, workspaceId, inviteId: revoked.inviteId })
    const open = await invite('aberto@example.com')

    const list = (uid: string) => h.service.listInvites({ uid, workspaceId })
    expect(await list(OWNER)).toEqual({
      pending: [
        {
          inviteId: open.inviteId,
          email: 'aberto@example.com',
          role: 'viewer',
          expiresAt: open.expiresAt,
        },
      ],
      invitedByYou: { [RODRIGO]: RODRIGO_EMAIL },
    })
    expect(await codeOf(list(RODRIGO))).toBe('space.forbidden')
    await transfer(h, workspaceId, OWNER, RODRIGO)
    expect((await list(RODRIGO)).invitedByYou).toEqual({})
  })
})

describe('auditoria', () => {
  it('registra criação, aceite e remoção, sem dados pessoais em claro', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'viewer')
    await h.service.removeMember({ actorUid: OWNER, workspaceId, targetUid: RODRIGO })

    const actions = h.state.audit.map((entry) => entry.action)
    expect(actions).toEqual([
      'space.shared_created',
      'invite.created',
      'invite.accepted',
      'member.removed',
    ])
    expect(JSON.stringify(h.state.audit)).not.toContain(RODRIGO_EMAIL)
  })

  it('o dono lê do mais recente ao mais antigo, sem uid nem hash (LIFE-50)', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'viewer')
    await h.service.createSharedSpace({ uid: OWNER, name: 'Outro' })

    const page = await h.service.listAudit({ uid: OWNER, workspaceId })
    expect(page.next).toBeNull()
    expect(page.entries.map(({ action, byYou, role }) => ({ action, byYou, role }))).toEqual([
      { action: 'invite.accepted', byYou: false, role: 'viewer' },
      { action: 'invite.created', byYou: true, role: 'viewer' },
      { action: 'space.shared_created', byYou: true, role: null },
    ])
    expect(Object.keys(page.entries[0]!).sort()).toEqual(['action', 'at', 'byYou', 'id', 'role'])
  })

  it('só o dono lê: editor e estranho são recusados', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    await joinAs(h, workspaceId, 'editor')
    for (const uid of [RODRIGO, 'estranho'])
      expect(await codeOf(h.service.listAudit({ uid, workspaceId }))).toBe('space.forbidden')
  })

  it('o espaço pessoal também mostra a auditoria ao dono', async () => {
    const h = harness()
    const { workspaceId } = await h.service.ensurePersonalSpace({ uid: OWNER })
    const { entries } = await h.service.listAudit({ uid: OWNER, workspaceId })
    expect(entries.map(({ action }) => action)).toEqual(['space.personal_created'])
  })

  it('pagina sem repetir nem pular, e recusa o cursor de outro espaço', async () => {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    const other = await sharedSpaceWithOwner(h)
    const [own, foreign] = h.state.audit
    for (let i = 0; i < AUDIT_PAGE; i++) h.state.audit.push({ ...own!, action: `x.${i}` })
    expect(foreign?.workspaceId).toBe(other)

    const first = await h.service.listAudit({ uid: OWNER, workspaceId })
    expect(first.entries).toHaveLength(AUDIT_PAGE)
    const second = await h.service.listAudit({ uid: OWNER, workspaceId, after: first.next! })
    expect(second.entries.map(({ action }) => action)).toEqual(['space.shared_created'])
    expect(second.next).toBeNull()
    expect(await codeOf(h.service.listAudit({ uid: OWNER, workspaceId, after: '1' }))).toBe(
      'validation.failed',
    )
  })
})

describe('vínculo com a pessoa da Casa (ADR-089)', () => {
  async function house() {
    const h = harness()
    const workspaceId = await sharedSpaceWithOwner(h)
    h.state.casaPeople.set(`${workspaceId}/ana`, { active: true })
    h.state.casaPeople.set(`${workspaceId}/bia`, { active: true })
    h.state.casaPeople.set(`${workspaceId}/caio`, { active: false })
    const invite = (casaPersonId?: string) =>
      h.service.createInvite({
        actorUid: OWNER,
        workspaceId,
        email: RODRIGO_EMAIL,
        role: 'editor',
        casaPersonId,
      })
    const accept = (token: string, uid = RODRIGO, authEmail = RODRIGO_EMAIL) =>
      h.service.acceptInvite({ uid, authEmail, emailVerified: true, token })
    const linkOf = (personId: string) => h.state.casaLinks.get(`${workspaceId}/${personId}`)
    return { ...h, workspaceId, invite, accept, linkOf }
  }

  it('quem aceita o convite é vinculado à pessoa escolhida; sem pessoa, ninguém é', async () => {
    const h = await house()
    expect(await h.accept((await h.invite()).token)).toMatchObject({ casaLinked: false })
    expect(h.state.casaLinks.size).toBe(0)
    // Quem já é membro também se vincula por convite.
    const result = await h.accept((await h.invite('ana')).token)
    expect(result).toMatchObject({ alreadyMember: true, casaLinked: true })
    expect(h.linkOf('ana')).toMatchObject({ uid: RODRIGO, personId: 'ana' })
  })

  it('convite de outra pessoa não vincula nem gasta o convite', async () => {
    const h = await house()
    const { token } = await h.invite('ana')
    expect(await codeOf(h.accept(token, 'mallory', 'mallory@example.com'))).toBe(
      'invite.email_mismatch',
    )
    expect(h.state.casaLinks.size).toBe(0)
    expect(await h.accept(token)).toMatchObject({ casaLinked: true })
  })

  it('recusa pessoa inexistente, inativa ou já vinculada, sem dar acesso ao espaço', async () => {
    const h = await house()
    expect(await codeOf(h.invite('ninguem'))).toBe('casa.person_invalid')
    expect(await codeOf(h.invite('caio'))).toBe('casa.person_invalid')
    const { token } = await h.invite('ana')
    await h.service.linkOwnCasaPerson({
      uid: OWNER,
      workspaceId: h.workspaceId,
      personId: 'ana',
    })
    expect(await codeOf(h.invite('ana'))).toBe('casa.person_linked')
    expect(await codeOf(h.accept(token))).toBe('casa.person_linked')
    expect(h.state.members.has(`${h.workspaceId}/${RODRIGO}`)).toBe(false)
  })

  it('uma conta representa só uma pessoa por espaço', async () => {
    const h = await house()
    await h.accept((await h.invite('ana')).token)
    expect(await codeOf(h.accept((await h.invite('bia')).token))).toBe('casa.account_linked')
    expect(h.linkOf('bia')).toBeUndefined()
  })

  it('só o dono se vincula sem convite', async () => {
    const h = await house()
    await h.accept((await h.invite()).token)
    const input = { workspaceId: h.workspaceId, personId: 'ana' }
    expect(await codeOf(h.service.linkOwnCasaPerson({ uid: RODRIGO, ...input }))).toBe(
      'space.forbidden',
    )
    await h.service.linkOwnCasaPerson({ uid: OWNER, ...input })
    expect(h.linkOf('ana')?.uid).toBe(OWNER)
  })

  it('a própria pessoa ou o dono desfaz; outro membro não. O cadastro continua', async () => {
    const h = await house()
    await h.accept((await h.invite('ana')).token)
    const unlink = (actorUid: string, personId = 'ana') =>
      h.service.unlinkCasaPerson({ actorUid, workspaceId: h.workspaceId, personId })
    expect(await codeOf(unlink('mallory'))).toBe('space.forbidden')
    await unlink(RODRIGO)
    expect(h.state.casaLinks.size).toBe(0)
    expect(h.state.casaPeople.has(`${h.workspaceId}/ana`)).toBe(true)
    await h.service.linkOwnCasaPerson({
      uid: OWNER,
      workspaceId: h.workspaceId,
      personId: 'bia',
    })
    expect(await codeOf(unlink(RODRIGO, 'bia'))).toBe('space.forbidden')
    await h.accept((await h.invite('ana')).token)
    await unlink(OWNER)
    expect(h.linkOf('ana')).toBeUndefined()
  })

  it('sair ou ser removido do espaço desfaz o vínculo', async () => {
    const h = await house()
    await h.accept((await h.invite('ana')).token)
    await h.service.leaveSpace({ uid: RODRIGO, workspaceId: h.workspaceId })
    expect(h.state.casaLinks.size).toBe(0)
    await h.accept((await h.invite('ana')).token)
    await h.service.removeMember({
      actorUid: OWNER,
      workspaceId: h.workspaceId,
      targetUid: RODRIGO,
    })
    expect(h.state.casaLinks.size).toBe(0)
  })
})
