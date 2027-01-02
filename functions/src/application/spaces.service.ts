import {
  INVITE_TTL_DAYS,
  InvitableRoleSchema,
  SCHEMA_VERSION,
  UidSchema,
  WorkspaceIdSchema,
  type Invite,
  type InvitableRole,
  type Membership,
  type SpaceAuditPage,
  type SpaceInvites,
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

/** Registros de auditoria por página. */
export const AUDIT_PAGE = 30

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
    casaPersonId?: string | undefined
  }): Promise<{ inviteId: string; token: string; expiresAt: string }>
  acceptInvite(input: {
    uid: string
    authEmail: string | undefined
    emailVerified: boolean
    token: string
  }): Promise<{
    workspaceId: string
    role: WorkspaceRole
    alreadyMember: boolean
    casaLinked: boolean
  }>
  revokeInvite(input: { actorUid: string; workspaceId: string; inviteId: string }): Promise<void>
  changeMemberRole(input: {
    actorUid: string
    workspaceId: string
    targetUid: string
    role: InvitableRole
  }): Promise<void>
  removeMember(input: { actorUid: string; workspaceId: string; targetUid: string }): Promise<void>
  leaveSpace(input: { uid: string; workspaceId: string }): Promise<void>
  /** Quem transfere passa a ser editor; para sair, usa `leaveSpace` depois. */
  transferSpace(input: { actorUid: string; workspaceId: string; targetUid: string }): Promise<void>
  /** Apaga para todos. Se falhar no meio, o dono continua com acesso e repete. */
  deleteSpace(input: { uid: string; workspaceId: string; name: string }): Promise<void>
  /** Só o dono lê. */
  listInvites(input: { uid: string; workspaceId: string }): Promise<SpaceInvites>
  /** O dono vincula a própria conta. Os demais só se vinculam aceitando um convite (ADR-089). */
  linkOwnCasaPerson(input: { uid: string; workspaceId: string; personId: string }): Promise<void>
  /** A própria pessoa ou o dono desfaz. Pessoa, compras e acertos não mudam. */
  unlinkCasaPerson(input: {
    actorUid: string
    workspaceId: string
    personId: string
  }): Promise<void>
  getRole(input: { uid: string; workspaceId: string }): Promise<WorkspaceRole | null>
  /** Só o dono lê, também no espaço pessoal. */
  listAudit(input: {
    uid: string
    workspaceId: string
    after?: string | undefined
  }): Promise<SpaceAuditPage>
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

/** Pendente e dentro do prazo. */
const isOpen = (invite: Invite, now: Date): boolean =>
  invite.status === 'pending' && Date.parse(invite.expiresAt) > now.getTime()

const ownedShared = (memberships: Membership[], uid: string): number =>
  memberships.filter((m) => m.role === 'owner' && m.workspaceId !== personalWorkspaceId(uid)).length

/** A pessoa da Casa precisa existir, estar ativa e não representar outra conta. */
async function requireFreePerson(
  tx: SpaceTx,
  workspaceId: string,
  personId: string,
  uid?: string,
): Promise<void> {
  const person = await tx.getCasaPerson(workspaceId, personId)
  if (!person?.active) throw new DomainError('casa.person_invalid')
  const link = await tx.getCasaLink(workspaceId, personId)
  if (link && link.uid !== uid) throw new DomainError('casa.person_linked')
  const own = uid === undefined ? null : await tx.findCasaLinkOf(workspaceId, uid)
  if (own && own.personId !== personId) throw new DomainError('casa.account_linked')
}

/**
 * Casos de uso de espaços e convites. Não importa Firebase: recebe a porta de persistência.
 * Convenção: todas as leituras de uma transação vêm antes das escritas.
 */
/** Tira a pessoa do espaço, com o vínculo na Casa e as folgas dela: o resto é de todos e fica. */
async function dropMember(tx: SpaceTx, workspaceId: string, uid: string): Promise<void> {
  const link = await tx.findCasaLinkOf(workspaceId, uid)
  const schedule = await tx.listScheduleIdsOf(workspaceId, uid)
  if (link) tx.deleteCasaLink(workspaceId, link.personId)
  for (const entryId of schedule) tx.deleteScheduleEntry(workspaceId, entryId)
  tx.deleteMember(workspaceId, uid)
  tx.deleteMembership(uid, workspaceId)
}

export function createSpaceService(deps: SpaceServiceDeps): SpaceService {
  const { store, now } = deps
  const iso = (date: Date) => date.toISOString()

  function audit(tx: SpaceTx, entry: Omit<AuditEntry, 'at'>): void {
    tx.addAudit({ ...entry, at: iso(now()) })
  }

  function linkPerson(tx: SpaceTx, workspaceId: string, personId: string, uid: string): void {
    const linkedAt = iso(now())
    tx.setCasaLink({ personId, workspaceId, uid, linkedAt, schemaVersion: SCHEMA_VERSION })
    audit(tx, {
      action: 'casa.person_linked',
      actorUid: uid,
      workspaceId,
      targetUid: uid,
      metadata: { personId },
    })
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
        if (ownedShared(await tx.listMemberships(uid), uid) >= MAX_OWNED_SHARED_SPACES)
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

    async createInvite({ actorUid, workspaceId, email, role, casaPersonId }) {
      // Token gerado fora da transação; só o hash é persistido.
      const token = deps.newToken()
      const inviteId = hashInviteToken(token)
      return store.transaction(async (tx) => {
        await requireOwner(tx, workspaceId, actorUid)
        if (casaPersonId) await requireFreePerson(tx, workspaceId, casaPersonId)
        const createdAt = now()
        const open = (await tx.listInvites(workspaceId)).filter((item) => isOpen(item, createdAt))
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
          casaPersonId: casaPersonId ?? null,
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
        // Vínculo impossível recusa o aceite inteiro: o convite continua valendo.
        const { casaPersonId } = invite
        if (casaPersonId) await requireFreePerson(tx, workspace.id, casaPersonId, uid)
        const casaLinked = casaPersonId !== null

        const at = iso(now())
        tx.setInvite(inviteId, { ...invite, status: 'accepted', acceptedBy: uid, acceptedAt: at })
        if (casaPersonId) linkPerson(tx, workspace.id, casaPersonId, uid)

        if (existing) {
          // Quem já é membro mantém o papel atual; o convite apenas se encerra.
          audit(tx, {
            action: 'invite.accepted',
            actorUid: uid,
            workspaceId: workspace.id,
            targetUid: uid,
            metadata: { alreadyMember: 'true' },
          })
          return { workspaceId: workspace.id, role: existing.role, alreadyMember: true, casaLinked }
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
        return { workspaceId: workspace.id, role: invite.role, alreadyMember: false, casaLinked }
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
        await dropMember(tx, workspaceId, targetUid)
        audit(tx, { action: 'member.removed', actorUid, workspaceId, targetUid, metadata: {} })
      })
    },

    async leaveSpace({ uid, workspaceId }) {
      return store.transaction(async (tx) => {
        const workspace = requireWorkspace(await tx.getWorkspace(workspaceId))
        if (workspace.type === 'personal') throw new DomainError('space.personal_locked')
        const member = await tx.getMember(workspaceId, uid)
        if (!member) throw new DomainError('space.not_found')
        if (member.role === 'owner') throw new DomainError('space.last_owner')
        await dropMember(tx, workspaceId, uid)
        audit(tx, {
          action: 'member.left',
          actorUid: uid,
          workspaceId,
          targetUid: uid,
          metadata: {},
        })
      })
    },

    async transferSpace({ actorUid, workspaceId, targetUid }) {
      return store.transaction(async (tx) => {
        const workspace = await requireOwner(tx, workspaceId, actorUid)
        const actor = await tx.getMember(workspaceId, actorUid)
        const target = await tx.getMember(workspaceId, targetUid)
        if (!actor || !target || targetUid === actorUid)
          throw new DomainError('space.invalid_target')
        if (ownedShared(await tx.listMemberships(targetUid), targetUid) >= MAX_OWNED_SHARED_SPACES)
          throw new DomainError('space.target_quota')

        tx.setWorkspace({ ...workspace, ownerUid: targetUid, updatedAt: iso(now()) })
        for (const member of [
          { ...target, role: 'owner' as const },
          { ...actor, role: 'editor' as const },
        ]) {
          tx.setMember(workspaceId, member)
          tx.setMembership(member.uid, {
            workspaceId,
            role: member.role,
            joinedAt: member.joinedAt,
            schemaVersion: SCHEMA_VERSION,
          })
        }
        audit(tx, { action: 'space.transferred', actorUid, workspaceId, targetUid, metadata: {} })
      })
    },

    async deleteSpace({ uid, workspaceId, name }) {
      // Primeiro saem os outros e os convites: ninguém mais lê, escreve ou entra enquanto apaga.
      await store.transaction(async (tx) => {
        const workspace = await requireOwner(tx, workspaceId, uid)
        if (workspace.name !== name) throw new DomainError('space.name_mismatch')
        const members = await tx.listMembers(workspaceId)
        const invites = await tx.listInvites(workspaceId)
        for (const member of members) {
          if (member.uid === uid) continue
          tx.deleteMember(workspaceId, member.uid)
          tx.deleteMembership(member.uid, workspaceId)
        }
        for (const invite of invites) tx.deleteInvite(invite.id)
        audit(tx, {
          action: 'space.delete_requested',
          actorUid: uid,
          workspaceId,
          targetUid: null,
          metadata: {},
        })
      })
      // shortcut: o que o dono gravar em outro aparelho durante estes segundos pode sobrar, sem
      // ninguém com acesso; apagar de novo depois da última transação se isso aparecer.
      await store.purge(workspaceId)
      await store.transaction(async (tx) => {
        tx.deleteMember(workspaceId, uid)
        tx.deleteMembership(uid, workspaceId)
        tx.deleteWorkspace(workspaceId)
      })
    },

    async listInvites({ uid, workspaceId }) {
      return store.transaction(async (tx) => {
        await requireOwner(tx, workspaceId, uid)
        const invites = await tx.listInvites(workspaceId)
        const at = now()
        return {
          pending: invites
            .filter((invite) => isOpen(invite, at))
            .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
            .map(({ id, emailLower, role, expiresAt }) => ({
              inviteId: id,
              email: emailLower,
              role,
              expiresAt,
            })),
          // Só o que a própria pessoa digitou: o dono novo não recebe os e-mails do anterior.
          invitedByYou: Object.fromEntries(
            invites.flatMap(({ createdBy, acceptedBy, emailLower }) =>
              createdBy === uid && acceptedBy ? [[acceptedBy, emailLower]] : [],
            ),
          ),
        }
      })
    },

    async linkOwnCasaPerson({ uid, workspaceId, personId }) {
      return store.transaction(async (tx) => {
        await requireOwner(tx, workspaceId, uid)
        await requireFreePerson(tx, workspaceId, personId, uid)
        linkPerson(tx, workspaceId, personId, uid)
      })
    },

    async unlinkCasaPerson({ actorUid, workspaceId, personId }) {
      return store.transaction(async (tx) => {
        const actor = await tx.getMember(workspaceId, actorUid)
        const link = await tx.getCasaLink(workspaceId, personId)
        if (!actor) throw new DomainError('space.forbidden')
        if (!link) return
        if (link.uid !== actorUid && !canManageMembers(actor.role)) {
          throw new DomainError('space.forbidden')
        }
        tx.deleteCasaLink(workspaceId, personId)
        audit(tx, {
          action: 'casa.person_unlinked',
          actorUid,
          workspaceId,
          targetUid: link.uid,
          metadata: { personId },
        })
      })
    },

    async listAudit({ uid, workspaceId, after }) {
      return store.transaction(async (tx) => {
        const member = await tx.getMember(workspaceId, uid)
        if (!canManageMembers(member?.role ?? null)) throw new DomainError('space.forbidden')
        // Um a mais que a página: diz se há próxima.
        const found = await tx.listAudit(workspaceId, AUDIT_PAGE + 1, after)
        if (!found) throw new DomainError('validation.failed')
        const page = found.slice(0, AUDIT_PAGE)
        return {
          // Campo a campo: um metadado novo não aparece na tela sem alguém decidir isso aqui.
          entries: page.map(({ id, action, at, actorUid, metadata }) => ({
            id,
            action,
            at,
            byYou: actorUid === uid,
            role: InvitableRoleSchema.safeParse(metadata.role).data ?? null,
          })),
          next: found.length > AUDIT_PAGE ? (page.at(-1)?.id ?? null) : null,
        }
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
