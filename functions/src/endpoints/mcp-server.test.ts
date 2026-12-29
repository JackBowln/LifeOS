import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import type { Auth } from 'firebase-admin/auth'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { searchKeyOf, type McpScope } from '@lifeos/contracts'
import { createMcpService } from '../application/mcp.service'
import { generateInviteToken } from '../domain/invites'
import { createMcpStore } from '../infrastructure/mcp-store'
import { createLifeOsMcp } from './mcp-server'

const DAY = 86_400_000
const START = new Date('2026-12-29T10:00:00.500Z')
const AT = '2026-12-01T09:00:00.000Z'
const ALL: McpScope[] = ['tasks:read', 'projects:read', 'inbox:read', 'notes:read', 'inbox:write']

/** Precisa do emulador do Firestore: roda em `pnpm test:rules` e é pulado em `pnpm test:unit`. */
describe.skipIf(!process.env['FIRESTORE_EMULATOR_HOST'])('servidor MCP com cliente real', () => {
  let app: App
  let db: Firestore
  let now = START
  let account: { disabled: boolean; tokensValidAfterTime: string } | null
  const logError = vi.fn()
  const auth = {
    getUsers: async () => ({ users: account ? [account] : [], notFound: [] }),
  } as unknown as Auth
  let ids = 0

  const makeService = () =>
    createMcpService({
      store: createMcpStore(db, auth),
      now: () => now,
      newId: () => `captura-${++ids}`,
      newToken: generateInviteToken,
    })

  async function connect(token: string | null, prefix = 'Bearer ') {
    const handler = createLifeOsMcp(makeService(), logError)
    const client = new Client(
      { name: 'teste', version: '1.0.0' },
      { versionNegotiation: { mode: 'auto' } },
    )
    await client.connect(
      new StreamableHTTPClientTransport(new URL('http://lifeos.test/mcp'), {
        fetch: (url, init) => handler.fetch(new Request(url, init)),
        ...(token ? { requestInit: { headers: { Authorization: prefix + token } } } : {}),
      }),
    )
    return client
  }

  async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args })
    const text = (result.content as { text: string }[])[0]!.text
    return {
      isError: result.isError === true,
      text,
      data: result.isError ? null : JSON.parse(text),
    }
  }

  const access = (scopes: McpScope[] = ALL, workspaceIds = ['casa']) =>
    makeService().create('ana', { name: 'Claude', scopes, workspaceIds })

  const base = (workspaceId: string, id: string, updatedAt = AT) => ({
    id,
    workspaceId,
    state: 'active',
    createdBy: 'ana',
    updatedBy: 'ana',
    createdAt: AT,
    updatedAt,
    version: 0,
    schemaVersion: 1,
    deletedAt: null,
  })
  const task = (workspaceId: string, id: string, title: string, extra = {}) =>
    db.doc(`workspaces/${workspaceId}/tasks/${id}`).set({
      ...base(workspaceId, id),
      title,
      description: 'Detalhe da tarefa',
      status: 'todo',
      priority: 'none',
      projectId: null,
      dueDate: null,
      estimateMinutes: null,
      completedAt: null,
      origin: 'manual',
      searchKey: searchKeyOf(title),
      ...extra,
    })

  beforeAll(() => {
    app = initializeApp({ projectId: 'demo-mcp' }, 'mcp')
    db = getFirestore(app)
  })
  afterAll(() => deleteApp(app))
  beforeEach(async () => {
    now = START
    account = { disabled: false, tokensValidAfterTime: AT }
    logError.mockClear()
    for (const name of ['mcpAccess', 'securityAudit', 'workspaces'])
      await db.recursiveDelete(db.collection(name))
    await db.doc('workspaces/casa').set({
      id: 'casa',
      name: 'Casa',
      type: 'shared',
      ownerUid: 'ana',
      createdAt: AT,
      updatedAt: AT,
      schemaVersion: 1,
    })
    await db.doc('workspaces/casa/members/ana').set({ role: 'owner' })
    await db.doc('workspaces/alheio/members/bia').set({ role: 'owner' })
    await task('casa', 't1', 'Pagar o gás')
    await task('casa', 't2', 'Pagar a luz', { status: 'done' })
    await task('casa', 't3', 'Pagar o antigo', { state: 'deleted', deletedAt: AT })
    await task('alheio', 't9', 'Segredo da Bia')
  })

  it('recusa quem não tem token, tem token errado ou vem de outro site', async () => {
    await expect(connect(null)).rejects.toThrow()
    await expect(connect(generateInviteToken())).rejects.toThrow()
    const { token } = await access()
    const post = (headers: Record<string, string>) =>
      createLifeOsMcp(makeService(), logError).fetch(
        new Request('http://lifeos.test/mcp', { method: 'POST', headers, body: '{}' }),
      )
    expect((await post({})).status).toBe(401)
    const outside = { authorization: `Bearer ${token}`, origin: 'https://exemplo.test' }
    expect((await post(outside)).status).toBe(403)
  })

  it('busca, lê e captura, com auditoria sem conteúdo nem token', async () => {
    const { token, access: created } = await access()
    const client = await connect(token)
    expect((await call(client, 'listar_espacos')).data).toEqual([
      { id: 'casa', name: 'Casa', canCapture: true },
    ])
    const found = await call(client, 'buscar', { workspaceId: 'casa', kind: 'tasks', query: 'GÁS' })
    expect(found.data.results).toMatchObject([{ id: 't1' }])
    const nothing = { workspaceId: 'casa', kind: 'tasks', query: 'inexistente' }
    expect((await call(client, 'buscar', nothing)).data.results).toEqual([])
    const open = await call(client, 'buscar', { workspaceId: 'casa', kind: 'tasks' })
    expect(open.data).toEqual({
      results: [
        {
          id: 't1',
          title: 'Pagar o gás',
          status: 'todo',
          priority: 'none',
          dueDate: null,
          projectId: null,
          updatedAt: AT,
        },
      ],
      incomplete: false,
    })
    const full = await call(client, 'ler', { workspaceId: 'casa', kind: 'tasks', id: 't1' })
    expect(full.data).toMatchObject({ description: 'Detalhe da tarefa' })
    expect(full.data).not.toHaveProperty('createdBy')

    const captured = await call(client, 'capturar', { workspaceId: 'casa', text: 'Ideia nova' })
    const item = await db.doc(`workspaces/casa/inboxItems/${captured.data.id}`).get()
    expect(item.data()).toMatchObject({ text: 'Ideia nova', createdBy: 'ana', state: 'active' })

    const audit = (await db.collection('securityAudit').get()).docs.map((entry) => entry.data())
    expect(audit.map(({ action }) => action).sort()).toEqual([
      'mcp.access_created',
      'mcp.inbox_captured',
      'mcp.read',
      'mcp.read',
      'mcp.read',
      'mcp.read',
      'mcp.read',
    ])
    expect(audit.every(({ metadata }) => metadata.access === created.id)).toBe(true)
    expect(JSON.stringify(audit)).not.toMatch(new RegExp(`${token}|gás|Ideia`, 'i'))
  })

  it('só oferece o que as permissões liberam', async () => {
    const { token } = await access(['tasks:read'])
    const client = await connect(token)
    const { tools } = await client.listTools()
    expect(tools.map(({ name }) => name)).toEqual(['listar_espacos', 'buscar', 'ler'])
    const notes = await client
      .callTool({ name: 'buscar', arguments: { workspaceId: 'casa', kind: 'notes' } })
      .then(
        (result) => result.isError,
        () => true,
      )
    expect(notes).toBe(true)
  })

  it('não alcança espaço de outra pessoa nem espaço fora do acesso', async () => {
    await expect(access(ALL, ['alheio'])).rejects.toThrow('Espaço não encontrado.')
    await db.doc('workspaces/outro/members/ana').set({ role: 'owner' })
    const client = await connect((await access()).token)
    for (const workspaceId of ['alheio', 'outro']) {
      const tasks = await call(client, 'buscar', { workspaceId, kind: 'tasks' })
      expect(tasks).toMatchObject({ isError: true, text: 'Espaço não encontrado.' })
      expect((await call(client, 'capturar', { workspaceId, text: 'x' })).isError).toBe(true)
    }
  })

  it('segue o papel de agora: leitor não captura, e quem saiu do espaço não lê', async () => {
    const client = await connect((await access()).token)
    await db.doc('workspaces/casa/members/ana').set({ role: 'viewer' })
    expect((await call(client, 'capturar', { workspaceId: 'casa', text: 'x' })).isError).toBe(true)
    expect((await call(client, 'buscar', { workspaceId: 'casa', kind: 'tasks' })).isError).toBe(
      false,
    )
    await db.doc('workspaces/casa/members/ana').delete()
    expect((await call(client, 'buscar', { workspaceId: 'casa', kind: 'tasks' })).isError).toBe(
      true,
    )
    expect((await call(client, 'listar_espacos')).data).toEqual([])
  })

  it('para de valer ao revogar, vencer, encerrar as sessões ou desativar a conta', async () => {
    const service = makeService()
    const { token, access: created } = await access()
    const client = await connect(token)
    const works = () =>
      call(client, 'listar_espacos').then(
        () => true,
        () => false,
      )
    expect(await works()).toBe(true)

    account = { disabled: true, tokensValidAfterTime: AT }
    expect(await works()).toBe(false)
    account = { disabled: false, tokensValidAfterTime: '2026-12-29T10:00:00.000Z' }
    expect(await works()).toBe(false)
    expect(await service.list('ana')).toMatchObject([{ status: 'ended' }])
    account = { disabled: false, tokensValidAfterTime: AT }
    now = new Date(START.getTime() + 90 * DAY)
    expect(await works()).toBe(false)
    expect(await service.list('ana')).toMatchObject([{ status: 'expired' }])
    now = START

    expect(await service.revoke('bia', created.id)).toEqual({ revoked: false })
    expect(await works()).toBe(true)
    expect(await service.revoke('ana', created.id)).toEqual({ revoked: true })
    expect(await works()).toBe(false)
  })

  it('limita os acessos por conta e não mostra erro interno ao assistente', async () => {
    for (let n = 0; n < 10; n++) await access()
    await expect(access()).rejects.toThrow('10 acessos')
    const token = generateInviteToken()
    const broken = { ...makeService(), authenticate: async () => ({ id: 'x', scopes: ALL }) }
    broken.spaces = async () => {
      throw new Error('segredo interno')
    }
    const handler = createLifeOsMcp(broken as never, logError)
    const client = new Client({ name: 'teste', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL('http://lifeos.test/mcp'), {
        fetch: (url, init) => handler.fetch(new Request(url, init)),
        requestInit: { headers: { Authorization: token } },
      }),
    )
    const result = await call(client, 'listar_espacos')
    expect(result).toMatchObject({ isError: true })
    expect(result.text).not.toContain('segredo')
    expect(logError).toHaveBeenCalledOnce()
  })
})
