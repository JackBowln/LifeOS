import {
  InboxItemSchema,
  MCP_ACCESS_DAYS,
  MCP_ACCESS_MAX,
  newInboxItem,
  NoteSchema,
  ProjectSchema,
  searchKeyOf,
  TaskSchema,
  type CreatedMcpAccess,
  type CreateMcpAccessInput,
  type InboxCapture,
  type InboxItem,
  type McpAccess,
  type McpAccessSummary,
  type McpScope,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { hashInviteToken } from '../domain/invites'
import { canRead, canWriteRecords } from '../domain/roles'
import type { AuditEntry } from './ports'

/** Registros lidos por busca. Acima disso a resposta avisa que está incompleta. */
export const MCP_SCAN_MAX = 500
export const MCP_RESULTS_MAX = 50

/**
 * O que sai de cada tipo. `pick` valida e descarta o resto: autores, versões e anexos não saem.
 */
const SUMMARY = {
  tasks: TaskSchema.pick({
    id: true,
    title: true,
    status: true,
    priority: true,
    dueDate: true,
    projectId: true,
    updatedAt: true,
  }),
  projects: ProjectSchema.pick({
    id: true,
    title: true,
    status: true,
    priority: true,
    startDate: true,
    dueDate: true,
    updatedAt: true,
  }),
  inbox: InboxItemSchema.pick({ id: true, text: true, url: true, kind: true, createdAt: true }),
  notes: NoteSchema.pick({ id: true, title: true, tags: true, updatedAt: true }),
}
const DETAIL = {
  tasks: SUMMARY.tasks.extend(
    TaskSchema.pick({
      description: true,
      estimateMinutes: true,
      completedAt: true,
      labels: true,
      checklist: true,
      progress: true,
      blockedBy: true,
      recurrence: true,
      createdAt: true,
    }).shape,
  ),
  projects: SUMMARY.projects.extend(
    ProjectSchema.pick({ description: true, createdAt: true }).shape,
  ),
  inbox: SUMMARY.inbox,
  notes: SUMMARY.notes.extend(NoteSchema.pick({ body: true, createdAt: true }).shape),
}
export type McpKind = keyof typeof SUMMARY

const COLLECTION: Record<McpKind, string> = {
  tasks: 'tasks',
  projects: 'projects',
  inbox: 'inboxItems',
  notes: 'notes',
}

export interface McpStore {
  access(id: string): Promise<McpAccess | null>
  accessOf(uid: string): Promise<(McpAccess & { id: string })[]>
  /** Devolve false se a conta já tem `max` acessos. */
  createAccess(id: string, access: McpAccess, max: number, audit: AuditEntry): Promise<boolean>
  /** Só apaga acesso da própria conta. Devolve false se não achou. */
  deleteAccess(id: string, uid: string, audit: AuditEntry): Promise<boolean>
  /** Nulo se a conta não existe mais ou foi desativada. */
  sessionsValidAfter(uid: string): Promise<Date | null>
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  spaceName(workspaceId: string): Promise<string | null>
  /** Os mais recentes primeiro, inclusive arquivados e na lixeira. */
  recent(workspaceId: string, collection: string, limit: number): Promise<unknown[]>
  record(workspaceId: string, collection: string, id: string): Promise<unknown>
  /** Grava item e auditoria juntos, se `allowed` aceitar o papel lido na mesma transação. */
  addInboxItem(
    item: InboxItem,
    allowed: (role: WorkspaceRole | null) => boolean,
    audit: AuditEntry,
  ): Promise<boolean>
  /** Auditoria de uma leitura e a hora do último uso. */
  recordUse(accessId: string, audit: AuditEntry): Promise<void>
}

export type McpCaller = McpAccess & { id: string }

interface Deps {
  store: McpStore
  now: () => Date
  newId: () => string
  newToken: () => string
}

export function createMcpService({ store, now, newId, newToken }: Deps) {
  const entry = (
    action: string,
    actorUid: string,
    workspaceId: string | null,
    metadata: Record<string, string>,
  ): AuditEntry => ({
    action,
    actorUid,
    workspaceId,
    targetUid: null,
    at: now().toISOString(),
    metadata,
  })

  function statusOf(access: McpAccess, validAfter: Date | null): McpAccessSummary['status'] {
    if (new Date(access.expiresAt) <= now()) return 'expired'
    // O Firebase guarda esse instante em segundos inteiros: no empate, o acesso cai.
    const createdSecond = Math.floor(Date.parse(access.createdAt) / 1000) * 1000
    return validAfter === null || validAfter.getTime() >= createdSecond ? 'ended' : 'active'
  }

  function summaryOf(id: string, access: McpAccess, validAfter: Date | null): McpAccessSummary {
    const { name, scopes, workspaceIds, createdAt, expiresAt, lastUsedAt } = access
    const status = statusOf(access, validAfter)
    return { id, name, scopes, workspaceIds, createdAt, expiresAt, lastUsedAt, status }
  }

  function requireScope(caller: McpCaller, scope: McpScope, workspaceId: string): void {
    if (!caller.scopes.includes(scope)) throw new DomainError('space.forbidden')
    if (!caller.workspaceIds.includes(workspaceId)) throw new DomainError('space.not_found')
  }

  /** O papel vale o de agora: quem saiu do espaço perde o acesso na hora. */
  async function requireRead(
    caller: McpCaller,
    kind: McpKind,
    workspaceId: string,
    tool: string,
  ): Promise<void> {
    requireScope(caller, `${kind}:read`, workspaceId)
    if (!canRead(await store.role(workspaceId, caller.uid)))
      throw new DomainError('space.not_found')
    await store.recordUse(
      caller.id,
      entry('mcp.read', caller.uid, workspaceId, { access: caller.id, tool, kind }),
    )
  }

  return {
    async create(uid: string, input: CreateMcpAccessInput): Promise<CreatedMcpAccess> {
      const roles = await Promise.all(input.workspaceIds.map((id) => store.role(id, uid)))
      if (!roles.every(canRead)) throw new DomainError('space.not_found')
      const token = newToken()
      const id = hashInviteToken(token)
      const createdAt = now()
      const access: McpAccess = {
        ...input,
        uid,
        createdAt: createdAt.toISOString(),
        expiresAt: new Date(createdAt.getTime() + MCP_ACCESS_DAYS * 86_400_000).toISOString(),
        lastUsedAt: null,
        schemaVersion: 1,
      }
      const audit = entry('mcp.access_created', uid, null, {
        access: id,
        scopes: input.scopes.join(' '),
        spaces: input.workspaceIds.join(' '),
      })
      if (!(await store.createAccess(id, access, MCP_ACCESS_MAX, audit)))
        throw new DomainError('mcp.limit_reached')
      return { token, access: summaryOf(id, access, new Date(0)) }
    },

    async list(uid: string): Promise<McpAccessSummary[]> {
      const [accesses, validAfter] = await Promise.all([
        store.accessOf(uid),
        store.sessionsValidAfter(uid),
      ])
      return accesses
        .map((access) => summaryOf(access.id, access, validAfter))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },

    async revoke(uid: string, id: string): Promise<{ revoked: boolean }> {
      const audit = entry('mcp.access_revoked', uid, null, { access: id })
      return { revoked: await store.deleteAccess(id, uid, audit) }
    },

    /** Quem é o dono do token, ou nulo se ele não vale mais. */
    async authenticate(token: string): Promise<McpCaller | null> {
      const id = hashInviteToken(token)
      const access = await store.access(id)
      if (!access) return null
      const status = statusOf(access, await store.sessionsValidAfter(access.uid))
      return status === 'active' ? { ...access, id } : null
    },

    async spaces(caller: McpCaller) {
      await store.recordUse(
        caller.id,
        entry('mcp.read', caller.uid, null, { access: caller.id, tool: 'listar_espacos' }),
      )
      const spaces = await Promise.all(
        caller.workspaceIds.map(async (id) => {
          const role = await store.role(id, caller.uid)
          if (!canRead(role)) return []
          return [{ id, name: await store.spaceName(id), canCapture: canWriteRecords(role) }]
        }),
      )
      return spaces.flat()
    },

    async search(
      caller: McpCaller,
      input: { workspaceId: string; kind: McpKind; query: string; includeDone: boolean },
    ) {
      await requireRead(caller, input.kind, input.workspaceId, 'buscar')
      const found = await store.recent(input.workspaceId, COLLECTION[input.kind], MCP_SCAN_MAX + 1)
      const words = searchKeyOf(input.query).split(' ')
      const matches = found.slice(0, MCP_SCAN_MAX).flatMap((data) => {
        const record = data as { state?: string; status?: string; searchKey?: string }
        if (record.state !== 'active') return []
        if (!input.includeDone && record.status === 'done') return []
        if (!words.every((word) => (record.searchKey ?? '').includes(word))) return []
        const parsed = SUMMARY[input.kind].safeParse(data)
        return parsed.success ? [parsed.data] : []
      })
      return {
        results: matches.slice(0, MCP_RESULTS_MAX),
        /** Há mais do que veio: vale refinar a busca. */
        incomplete: matches.length > MCP_RESULTS_MAX || found.length > MCP_SCAN_MAX,
      }
    },

    async read(caller: McpCaller, input: { workspaceId: string; kind: McpKind; id: string }) {
      await requireRead(caller, input.kind, input.workspaceId, 'ler')
      const data = await store.record(input.workspaceId, COLLECTION[input.kind], input.id)
      const parsed = DETAIL[input.kind].safeParse(data)
      // Lixeira e arquivo ficam de fora, como na busca.
      if (!parsed.success || (data as { state?: string }).state !== 'active')
        throw new DomainError('mcp.record_missing')
      return parsed.data
    },

    async capture(caller: McpCaller, workspaceId: string, capture: InboxCapture) {
      requireScope(caller, 'inbox:write', workspaceId)
      const at = now().toISOString()
      const item = newInboxItem(capture, { id: newId(), workspaceId, uid: caller.uid, now: at })
      const audit = entry('mcp.inbox_captured', caller.uid, workspaceId, {
        access: caller.id,
        tool: 'capturar',
        item: item.id,
      })
      if (!(await store.addInboxItem(item, canWriteRecords, audit)))
        throw new DomainError('space.forbidden')
      return { id: item.id }
    },
  }
}
export type McpService = ReturnType<typeof createMcpService>
