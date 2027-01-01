export interface CspViolation {
  directive: string
  blocked: string
  /** Só o primeiro trecho do caminho: o resto pode trazer identificador de registro. */
  page: string
  source?: string
}

const MAX_BYTES = 10_000
const WEB = /^https?:$/

function parseUrl(value: unknown): URL | undefined {
  return typeof value === 'string' && URL.canParse(value) ? new URL(value) : undefined
}

/**
 * Lê o aviso que o navegador envia quando a CSP bloqueia algo. Qualquer um pode chamar o endereço,
 * então só sai daqui o que tem forma conhecida: nem caminho completo, nem query, nem trecho de código.
 * Devolve undefined para o que não é aviso ou veio de uma extensão do navegador.
 */
export function readCspReport(raw: Uint8Array | undefined): CspViolation | undefined {
  if (!raw || raw.byteLength > MAX_BYTES) return undefined
  let report: Record<string, unknown> | null | undefined
  try {
    const body = JSON.parse(new TextDecoder().decode(raw)) as {
      'csp-report'?: Record<string, unknown> | null
    } | null
    report = body?.['csp-report']
  } catch {
    return undefined
  }
  if (!report) return undefined

  const directive = String(report['effective-directive'] || report['violated-directive'] || '')
    .split(' ')[0]!
    .toLowerCase()
  if (!/^[a-z-]{1,40}$/.test(directive)) return undefined

  const blockedUri = report['blocked-uri']
  const blockedUrl = parseUrl(blockedUri)
  // Chrome manda "inline", "eval" ou só o esquema ("data", "blob"); os demais casos são endereços.
  const blocked = blockedUrl
    ? WEB.test(blockedUrl.protocol)
      ? blockedUrl.origin
      : blockedUrl.protocol.slice(0, -1)
    : blockedUri
  if (typeof blocked !== 'string' || !/^[a-z0-9:/.[\]-]{1,200}$/i.test(blocked)) return undefined

  const source = parseUrl(report['source-file'])
  if (`${blocked} ${source?.protocol ?? ''}`.includes('-extension')) return undefined

  const page = parseUrl(report['document-uri'])
  return {
    directive,
    blocked,
    page: page ? `/${page.pathname.split('/')[1]!.slice(0, 40)}` : '',
    ...(source && WEB.test(source.protocol) && { source: source.origin }),
  }
}
