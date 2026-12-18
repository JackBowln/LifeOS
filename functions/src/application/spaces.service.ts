import {
  INVITE_TTL_DAYS,
  SCHEMA_VERSION,
  UidSchema,
  WorkspaceIdSchema,
  type Invite,
  type InvitableRole,
  type Workspace,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { assertInviteAcceptable, hashEmail, hashInviteToken, inviteExpiry } from '../domain/invites'
import { canManageMembers } from '../domain/roles'
import type { AuditEntry, SpaceStore, SpaceTx } from './ports'

/** Máximo de espaços compartilhados que um usuário pode ser dono (cota inicial). */
export const MAX_OWNED_SHARED_SPACES = 10

/** Convites ainda válidos (pendentes e não expirados) por espaço. Revogar ou expirar libera vaga. */
export const MAX_PENDING_INVITES = 20

export interface SpaceServiceDeps {
  store: SpaceStore
  now: () => Date
  newWorkspaceId: () => string
  newToken: () => string
}

export interface SpaceService {
  ensurePersonalSpace(input: { uid: string }): Promise<{ workspaceId: string; created: boolean }>
  createSharedSpace(input: { uid: string; name: string }): Promise<{ workspaceId: string }>
  createInvite(input: {
    actorUid: string
    workspaceId: string
    email: string
    role: InvitableRole
  }): Promise<{ inviteId: string; token: string; expiresAt: string }>
  acceptInvite(input: {
    uid: string
    authEmail: string | undefined
    emailVerified: boolean
    token: string
  }): Promise<{ workspaceId: string; role: WorkspaceRole; alreadyMember: boolean }>
  revokeInvite(input: { actorUid: string; workspaceId: string; inviteId: string }): Promise<void>
  changeMemberRole(input: {
    actorUid: string
    workspaceId: string
    targetUid: string
    role: InvitableRole
  }): Promise<void>
  removeMember(input: { actorUid: string; workspaceId: string; targetUid: string }): Promise<void>
  leaveSpace(input: { uid: string; workspaceId: string }): Promise<void>
  getRole(input: { uid: string; workspaceId: string }): Promise<WorkspaceRole | null>
}

/** ID determinístico do espaço pessoal: um por usuário, criado uma única vez. */
export function personalWorkspaceId(uid: string): string {
  return WorkspaceIdSchema.parse(`personal-${UidSchema.parse(uid)}`)
}

function requireWorkspace(workspace: Workspace | null): Workspace {
  if (!workspace) throw new DomainError('space.not_found')
  return workspace
}

/** Garante que o ator é owner de um espaço compartilhado. Papéis vivem em domain/roles. */
async function requireOwner(
  tx: SpaceTx,
  workspaceId: string,
  actorUid: string,
): Promise<Workspace> {
  const workspace = requireWorkspace(await tx.getWorkspace(workspaceId))
  if (workspace.type === 'personal') throw new DomainError('space.personal_locked')
  const actor = await tx.getMember(workspaceId, actorUid)
  if (!canManageMembers(actor?.role ?? null)) throw new DomainError('space.forbidden')
  return workspace
}

/**
 * Casos de uso de espaços e convites. Não importa Firebase: recebe a porta de persistência.
 * Convenção: todas as leituras de uma transação vêm antes das escritas.
 */
export function createSpaceService(deps: SpaceServiceDeps): SpaceService {
  const { store, now } = deps
  const iso = (date: Date) => date.toISOString()

  function audit(tx: SpaceTx, entry: Omit<AuditEntry, 'at'>): void {
    tx.addAudit({ ...entry, at: iso(now()) })
  }

  return {
    async ensurePersonalSpace({ uid }) {
      const workspaceId = personalWorkspaceId(uid)
      return store.transaction(async (tx) => {
        const existing = await tx.getWorkspace(workspaceId)
        if (existing) return { workspaceId, created: false }

        const at = iso(now())
        tx.setWorkspace({
          id: workspaceId,
          type: 'personal',
          name: 'Pessoal',
          ownerUid: uid,
          createdAt: at,
          updatedAt: at,
          schemaVersion: SCHEMA_VERSION,
        })
        tx.setMember(workspaceId, {
          uid,
          role: 'owner',
          joinedAt: at,
          addedBy: uid,
          schemaVersion: SCHEMA_VERSION,
        })
        tx.setMembership(uid, {
          workspaceId,
          role: 'owner',
          joinedAt: at,
          schemaVersion: SCHEMA_VERSION,
        })
        audit(tx, {
          action: 'space.personal_created',
          actorUid: uid,
          workspaceId,
          targetUid: null,
          metadata: {},
        })
        return { workspaceId, created: true }
      })
    },

    async createSharedSpace({ uid, name }) {
      const workspaceId = WorkspaceIdSchema.parse(deps.newWorkspaceId())
      return store.transaction(async (tx) => {
        const memberships = await tx.listMemberships(uid)
        const personalId = personalWorkspaceId(uid)
        const ownedShared = memberships.filter(
          (m) => m.role === 'owner' && m.workspaceId !== personalId,
        )
        if (ownedShared.length >= MAX_OWNED_SHARED_SPACES)
          throw new DomainError('space.quota_exceeded')

        const at = iso(now())
        tx.setWorkspace({
          id: workspaceId,
          type: 'shared',
          name,
          ownerUid: uid,
          createdAt: at,
          updatedAt: at,
          schemaVersion: SCHEMA_VERSION,
        })
        tx.setMember(workspaceId, {
          uid,
          role: 'owner',
          joinedAt: at,
          addedBy: uid,
          schemaVersion: SCHEMA_VERSION,
        })
        tx.setMembership(uid, {
          workspaceId,
          role: 'owner',
          joinedAt: at,
          schemaVersion: SCHEMA_VERSION,
        })
        audit(tx, {
          action: 'space.shared_created',
          actorUid: uid,
          workspaceId,
          targetUid: null,
          metadata: {},
        })
        return { workspaceId }
      })
    },

    async createInvite({ actorUid, workspaceId, email, role }) {
      // Token gerado fora da transação; só o hash é persistido.
      const token = deps.newToken()
      const inviteId = hashInviteToken(token)
      return store.transaction(async (tx) => {
        await requireOwner(tx, workspaceId, actorUid)
        const createdAt = now()
        const open = (await tx.listPendingInvites(workspaceId)).filter(
          (item) => Date.parse(item.expiresAt) > createdAt.getTime(),
        )
        if (open.length >= MAX_PENDING_INVITES) throw new DomainError('invite.limit_reached')
        const expiresAt = inviteExpiry(createdAt)
        const invite: Invite = {
          workspaceId,
          emailLower: email,
          role,
          status: 'pending',
          createdBy: actorUid,
          createdAt: iso(createdAt),
          expiresAt: iso(expiresAt),
          acceptedBy: null,
          acceptedAt: null,
          schemaVersion: SCHEMA_VERSION,
        }
        tx.setInvite(inviteId, invite)
        // O e-mail convidado entra na auditoria apenas como hash.
        audit(tx, {
          action: 'invite.created',
          actorUid,
          workspaceId,
          targetUid: null,
          metadata: { role, emailHash: hashEmail(email), ttlDays: String(INVITE_TTL_DAYS) },
        })
        return { inviteId, token, expiresAt: iso(expiresAt) }
      })
    },

    async acceptInvite({ uid, authEmail, emailVerified, token }) {
      const inviteId = hashInviteToken(token)
      return store.transaction(async (tx) => {
        const invite = await tx.getInvite(inviteId)
        if (!invite) throw new DomainError('invite.invalid')
        const workspace = requireWorkspace(await tx.getWorkspace(invite.workspaceId))
        const existing = await tx.getMember(workspace.id, uid)

        assertInviteAcceptable(invite, { now: now(), authEmail, emailVerified })

        const at = iso(now())
        tx.setInvite(inviteId, { ...invite, status: 'accepted', acceptedBy: uid, acceptedAt: at })

        if (existing) {
          // Quem já é membro mantém o papel atual; o convite apenas se encerra.
          audit(tx, {
            action: 'invite.accepted',
            actorUid: uid,
            workspaceId: workspace.id,
            targetUid: uid,
            metadata: { alreadyMember: 'true' },
          })
          return { workspaceId: workspace.id, role: existing.role, alreadyMember: true }
        }

        tx.setMember(workspace.id, {
          uid,
          role: invite.role,
          joinedAt: at,
          addedBy: invite.createdBy,
          schemaVersion: SCHEMA_VERSION,
        })
        tx.setMembership(uid, {
          workspaceId: workspace.id,
          role: invite.role,
          joinedAt: at,
          schemaVersion: SCHEMA_VERSION,
        })
        audit(tx, {
          action: 'invite.accepted',
          actorUid: uid,
          workspaceId: workspace.id,
          targetUid: uid,
          metadata: { role: invite.role },
        })
        return { workspaceId: workspace.id, role: invite.role, alreadyMember: false }
      })
    },

    async revokeInvite({ actorUid, workspaceId, inviteId }) {
      return store.transaction(async (tx) => {
        await requireOwner(tx, workspaceId, actorUid)
        const invite = await tx.getInvite(inviteId)
        if (!invite || invite.workspaceId !== workspaceId) throw new DomainError('invite.invalid')
        if (invite.status === 'revoked') throw new DomainError('invite.revoked')
        if (invite.status === 'accepted') throw new DomainError('invite.already_used')
        tx.setInvite(inviteId, { ...invite, status: 'revoked' })
        audit(tx, {
          action: 'invite.revoked',
          actorUid,
          workspaceId,
          targetUid: null,
          metadata: {},
        })
      })
    },

    async changeMemberRole({ actorUid, workspaceId, targetUid, role }) {
      return store.transaction(async (tx) => {
        await requireOwner(tx, workspaceId, actorUid)
        const target = await tx.getMember(workspaceId, targetUid)
        if (!target || targetUid === actorUid || target.role === 'owner') {
          throw new DomainError('space.invalid_target')
        }
        tx.setMember(workspaceId, { ...target, role })
        tx.setMembership(targetUid, {
          workspaceId,
          role,
          joinedAt: target.joinedAt,
          schemaVersion: SCHEMA_VERSION,
        })
        audit(tx, {
          action: 'member.role_changed',
          actorUid,
          workspaceId,
          targetUid,
          metadata: { role },
        })
      })
    },

    async removeMember({ actorUid, workspaceId, targetUid }) {
      return store.transaction(async (tx) => {
        await requireOwner(tx, workspaceId, actorUid)
        const target = await tx.getMember(workspaceId, targetUid)
        if (!target || targetUid === actorUid || target.role === 'owner') {
          throw new DomainError('space.invalid_target')
        }
        tx.deleteMember(workspaceId, targetUid)
        tx.deleteMembership(targetUid, workspaceId)
        audit(tx, { action: 'member.removed', actorUid, workspaceId, targetUid, metadata: {} })
      })
    },

    async leaveSpace({ uid, workspaceId }) {
      return store.transaction(async (tx) => {
        const workspace = requireWorkspace(await tx.getWorkspace(workspaceId))
        if (workspace.type === 'personal') throw new DomainError('space.personal_locked')
        const member = await tx.getMember(workspaceId, uid)
        if (!member) throw new DomainError('space.not_found')
        // Sem transferência de propriedade nesta fase, o owner não pode sair.
        if (member.role === 'owner') throw new DomainError('space.last_owner')
        tx.deleteMember(workspaceId, uid)
        tx.deleteMembership(uid, workspaceId)
        audit(tx, {
          action: 'member.left',
          actorUid: uid,
          workspaceId,
          targetUid: uid,
          metadata: {},
        })
      })
    },

    async getRole({ uid, workspaceId }) {
      return store.transaction(async (tx) => {
        const member = await tx.getMember(workspaceId, uid)
        return member?.role ?? null
      })
    },
  }
}
