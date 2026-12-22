import { ListenBrainzListenSchema, type ListenBrainzListen } from '@lifeos/contracts'

/**
 * ListenBrainz (ADR-050): leitura do histórico público de escuta. Funções puras, sem rede. A API
 * não exige chave para ler as escutas de um usuário; por isso nenhum segredo é guardado.
 */

export const LISTENBRAINZ_API = 'https://api.listenbrainz.org'

const USER_AGENT = 'LifeOS/0.1 (+https://life-os-c856a.web.app)'

/**
 * Endereço das escutas do usuário (count limitado pelo chamador). Com `before`, pede só as escutas
 * anteriores a esse instante (max_ts), para a paginação do histórico.
 */
export function listensUrl(username: string, count: number, before?: number): string {
  const base = `${LISTENBRAINZ_API}/1/user/${encodeURIComponent(username)}/listens?count=${count}`
  return before === undefined ? base : `${base}&max_ts=${before}`
}

export function listensHeaders(): Record<string, string> {
  return { 'User-Agent': USER_AGENT, Accept: 'application/json' }
}

const MBID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** Capa de 250 px no Cover Art Archive, pelos identificadores que o ListenBrainz já envia. */
function coverUrl(mapping: Record<string, unknown> | undefined): string | null {
  const id = mapping?.['caa_id']
  const release = mapping?.['caa_release_mbid']
  if (!Number.isSafeInteger(id) || typeof release !== 'string' || !MBID.test(release)) return null
  return `https://coverartarchive.org/release/${release}/${String(id)}-250.jpg`
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

/** Verdadeiro quando a resposta tem o envelope esperado (payload com a lista de escutas). */
export function hasListensPayload(body: unknown): boolean {
  const payload = record(record(body)?.['payload'])
  return payload !== undefined && Array.isArray(payload['listens'])
}

/**
 * Lê as escutas da resposta. Escuta sem artista, faixa ou instante válido é descartada, para que
 * um item estranho não derrube a lista inteira.
 */
export function parseListens(body: unknown): ListenBrainzListen[] {
  const payload = record(record(body)?.['payload'])
  const raw = Array.isArray(payload?.['listens']) ? (payload['listens'] as unknown[]) : []
  const out: ListenBrainzListen[] = []
  for (const item of raw) {
    const entry = record(item)
    const meta = record(entry?.['track_metadata'])
    const candidate = {
      listenedAt: entry?.['listened_at'],
      artist: meta?.['artist_name'],
      track: meta?.['track_name'],
      release: typeof meta?.['release_name'] === 'string' ? meta['release_name'] : null,
      coverUrl: coverUrl(record(meta?.['mbid_mapping'])),
    }
    const parsed = ListenBrainzListenSchema.safeParse(candidate)
    if (parsed.success) out.push(parsed.data)
  }
  return out
}
