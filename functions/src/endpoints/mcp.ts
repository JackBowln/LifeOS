import { randomUUID } from 'node:crypto'
import { toNodeHandler } from '@modelcontextprotocol/node'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { onCall, onRequest } from 'firebase-functions/v2/https'
import { CreateMcpAccessInputSchema, RevokeMcpAccessInputSchema } from '@lifeos/contracts'
import { createMcpService, type McpService } from '../application/mcp.service'
import { generateInviteToken } from '../domain/invites'
import { createMcpStore } from '../infrastructure/mcp-store'
import { parseInput, REGION, requireCaller, run } from './callables'
import { createLifeOsMcp } from './mcp-server'

let cached: McpService | undefined
function service(): McpService {
  cached ??= createMcpService({
    store: createMcpStore(getFirestore(), getAuth()),
    now: () => new Date(),
    newId: randomUUID,
    newToken: generateInviteToken,
  })
  return cached
}

/** Cria um acesso para um assistente de IA. O token só existe nesta resposta (ADR-149). */
export const createMcpAccess = onCall({ region: REGION }, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(CreateMcpAccessInputSchema, request.data)
  return run('createMcpAccess', () => service().create(caller.uid, input))
})

export const listMcpAccess = onCall({ region: REGION }, (request) => {
  const caller = requireCaller(request)
  return run('listMcpAccess', () => service().list(caller.uid))
})

export const revokeMcpAccess = onCall({ region: REGION }, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(RevokeMcpAccessInputSchema, request.data)
  return run('revokeMcpAccess', () => service().revoke(caller.uid, input.id))
})

/** Só o nome do erro vai para o log: a mensagem pode ter conteúdo da pessoa. */
const logError = (error: unknown) =>
  logger.error('mcp.error', { errorName: error instanceof Error ? error.name : 'unknown' })

/** Servidor MCP. O limite de instâncias segura o custo de quem insiste sem token. */
export const mcp = onRequest({ region: REGION, maxInstances: 3 }, async (request, response) => {
  await toNodeHandler(createLifeOsMcp(service(), logError))(request, response, request.body)
})
