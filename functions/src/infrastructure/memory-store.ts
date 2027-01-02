import type { CasaPersonLink, Invite, Member, Membership, Workspace } from '@lifeos/contracts'
import type { AuditEntry, SpaceStore, SpaceTx } from '../application/ports'

/** Estado em memória, usado pelos testes de unidade e pelo modo de desenvolvimento sem emuladores. */
export interface MemoryState {
  workspaces: Map<string, Workspace>
  members: Map<string, Member>
  memberships: Map<string, Membership>
  invites: Map<string, Invite>
  casaPeople: Map<string, { active: boolean }>
  casaLinks: Map<string, CasaPersonLink>
  /** Dono de cada período, por `espaço/período`. */
  schedule: Map<string, string>
  audit: AuditEntry[]
}

export function createMemoryState(): MemoryState {
  return {
    workspaces: new Map(),
    members: new Map(),
    memberships: new Map(),
    invites: new Map(),
    casaPeople: new Map(),
    casaLinks: new Map(),
    schedule: new Map(),
    audit: [],
  }
}

const memberKey = (workspaceId: string, uid: string) => `${workspaceId}/${uid}`
const membershipKey = (uid: string, workspaceId: string) => `${uid}/${workspaceId}`

/** Implementação de SpaceStore sobre um Map. Não há concorrência real: serve para testes e regras puras. */
export function createMemoryStore(
  state: MemoryState = createMemoryState(),
): SpaceStore & { state: MemoryState } {
  return {
    state,
    async transaction<T>(work: (tx: SpaceTx) => Promise<T>): Promise<T> {
      const tx: SpaceTx = {
        async getWorkspace(id) {
          return state.workspaces.get(id) ?? null
        },
        async getMember(workspaceId, uid) {
          return state.members.get(memberKey(workspaceId, uid)) ?? null
        },
        async listMembers(workspaceId) {
          return [...state.members.entries()]
            .filter(([key]) => key.startsWith(`${workspaceId}/`))
            .map(([, member]) => member)
        },
        async listMemberships(uid) {
          return [...state.memberships.entries()]
            .filter(([key]) => key.startsWith(`${uid}/`))
            .map(([, membership]) => membership)
        },
        async getInvite(inviteId) {
          return state.invites.get(inviteId) ?? null
        },
        async listInvites(workspaceId) {
          return [...state.invites]
            .map(([id, invite]) => ({ ...invite, id }))
            .filter((invite) => invite.workspaceId === workspaceId)
        },
        async getCasaPerson(workspaceId, personId) {
          return state.casaPeople.get(`${workspaceId}/${personId}`) ?? null
        },
        async getCasaLink(workspaceId, personId) {
          return state.casaLinks.get(`${workspaceId}/${personId}`) ?? null
        },
        async findCasaLinkOf(workspaceId, uid) {
          const links = [...state.casaLinks.values()]
          return links.find((link) => link.workspaceId === workspaceId && link.uid === uid) ?? null
        },
        async listScheduleIdsOf(workspaceId, uid) {
          return [...state.schedule]
            .filter(([key, owner]) => key.startsWith(`${workspaceId}/`) && owner === uid)
            .map(([key]) => key.slice(workspaceId.length + 1))
        },
        setWorkspace(workspace) {
          state.workspaces.set(workspace.id, workspace)
        },
        deleteWorkspace(id) {
          state.workspaces.delete(id)
        },
        setMember(workspaceId, member) {
          state.members.set(memberKey(workspaceId, member.uid), member)
        },
        deleteMember(workspaceId, uid) {
          state.members.delete(memberKey(workspaceId, uid))
        },
        setMembership(uid, membership) {
          state.memberships.set(membershipKey(uid, membership.workspaceId), membership)
        },
        deleteMembership(uid, workspaceId) {
          state.memberships.delete(membershipKey(uid, workspaceId))
        },
        setInvite(inviteId, invite) {
          state.invites.set(inviteId, invite)
        },
        deleteInvite(inviteId) {
          state.invites.delete(inviteId)
        },
        setCasaLink(link) {
          state.casaLinks.set(`${link.workspaceId}/${link.personId}`, link)
        },
        deleteCasaLink(workspaceId, personId) {
          state.casaLinks.delete(`${workspaceId}/${personId}`)
        },
        deleteScheduleEntry(workspaceId, entryId) {
          state.schedule.delete(`${workspaceId}/${entryId}`)
        },
        addAudit(entry) {
          state.audit.push(entry)
        },
        async listAudit(workspaceId, max, after) {
          const entries = state.audit
            .map((entry, index) => ({ ...entry, id: String(index) }))
            .filter((entry) => entry.workspaceId === workspaceId)
            .reverse()
          const start = after ? entries.findIndex((entry) => entry.id === after) + 1 : 0
          return after && start === 0 ? null : entries.slice(start, start + max)
        },
      }
      return work(tx)
    },
    async purge(workspaceId) {
      for (const map of [state.casaPeople, state.casaLinks, state.schedule])
        for (const key of map.keys()) if (key.startsWith(`${workspaceId}/`)) map.delete(key)
    },
  }
}
