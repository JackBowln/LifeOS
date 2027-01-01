import { logger } from 'firebase-functions'
import { onRequest } from 'firebase-functions/v2/https'
import { readCspReport } from '../domain/csp-report'
import { REGION } from './callables'

/**
 * Recebe do navegador os bloqueios da CSP (ADR-159), pelo endereço /csp-relatorio do site. É aberto,
 * porque a tela de entrada também avisa. Só grava no log; uma instância segura o custo de quem insiste.
 */
export const cspReport = onRequest({ region: REGION, maxInstances: 1 }, (request, response) => {
  const violation = request.method === 'POST' ? readCspReport(request.rawBody) : undefined
  if (violation) logger.warn('csp.violation', violation)
  response.status(204).end()
})
