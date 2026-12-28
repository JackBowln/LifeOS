import { z } from 'zod'
import {
  GMAIL_BODY_MAX,
  GmailListItemSchema,
  GmailMessageSchema,
  type GmailDraftInput,
  type GmailListItem,
  type GmailMessage,
  type GmailMessagesInput,
} from '@lifeos/contracts'
import type { HttpRequest } from './providers'

/**
 * Gmail (ADR-147). Funções puras: montam as requisições e traduzem as respostas. O token também
 * permitiria enviar; por isso só existem `gmailRead`, sempre GET, e `gmailDraftRequest`.
 */

const API = 'https://gmail.googleapis.com/gmail/v1/users/me'
export const GMAIL_PAGE_SIZE = 20

export function gmailRead(path: string, token: string): HttpRequest & { method: 'GET' } {
  return { url: `${API}${path}`, method: 'GET', headers: { Authorization: `Bearer ${token}` } }
}

/** Sem busca, só a caixa de entrada; com busca, todo o Gmail, menos spam e lixeira. */
export function gmailListPath({ query, pageToken }: GmailMessagesInput): string {
  const params = new URLSearchParams({ maxResults: String(GMAIL_PAGE_SIZE) })
  if (query) params.set('q', query)
  else params.set('labelIds', 'INBOX')
  if (pageToken) params.set('pageToken', pageToken)
  return `/messages?${params}`
}

export const gmailSummaryPath = (id: string) =>
  `/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`
export const gmailMessagePath = (id: string) => `/messages/${id}?format=full`

/** Assunto em blocos codificados (RFC 2047): acentos passam, e nada vira outro cabeçalho. */
function encodedSubject(subject: string): string {
  const words: string[] = []
  let word = ''
  for (const char of subject) {
    if (Buffer.byteLength(word + char) > 45) {
      words.push(word)
      word = ''
    }
    word += char
  }
  if (word) words.push(word)
  return words.map((text) => `=?UTF-8?B?${Buffer.from(text).toString('base64')}?=`).join('\r\n ')
}

/** Cria um rascunho. O remetente fica de fora: o Gmail usa o da conta. */
export function gmailDraftRequest(draft: GmailDraftInput, token: string): HttpRequest {
  const body = Buffer.from(draft.body.replace(/\r?\n/g, '\r\n')).toString('base64')
  const mime = [
    ...(draft.to.length ? [`To: ${draft.to.join(',\r\n ')}`] : []),
    ...(draft.subject ? [`Subject: ${encodedSubject(draft.subject)}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    ...(body.match(/.{1,76}/g) ?? []),
  ].join('\r\n')
  return {
    url: `${API}/drafts`,
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { raw: Buffer.from(mime).toString('base64url') } }),
  }
}

// ---------- Respostas ----------

const Profile = z.object({ emailAddress: z.string().min(1).max(120) })
export function parseGmailAccount(body: unknown): string | null {
  const parsed = Profile.safeParse(body)
  return parsed.success ? parsed.data.emailAddress : null
}

const List = z.object({
  messages: z.array(z.object({ id: z.string() })).default([]),
  nextPageToken: z.string().optional(),
})
/** Nulo quando a resposta não tem o formato esperado. */
export function parseGmailList(body: unknown) {
  const parsed = List.safeParse(body)
  if (!parsed.success) return null
  return {
    ids: parsed.data.messages.map(({ id }) => id),
    nextPageToken: parsed.data.nextPageToken ?? null,
  }
}

interface Part {
  mimeType?: string | undefined
  filename?: string | undefined
  headers?: { name: string; value: string }[] | undefined
  body?: { data?: string | undefined } | undefined
  parts?: Part[] | undefined
}
const PartSchema: z.ZodType<Part> = z.lazy(() =>
  z.object({
    mimeType: z.string().optional(),
    filename: z.string().optional(),
    headers: z.array(z.object({ name: z.string(), value: z.string() })).optional(),
    body: z.object({ data: z.string().optional() }).optional(),
    parts: z.array(PartSchema).optional(),
  }),
)
const Message = z.object({
  id: z.string(),
  labelIds: z.array(z.string()).default([]),
  snippet: z.string().default(''),
  internalDate: z.string(),
  payload: PartSchema,
})

function header(part: Part, name: string): string {
  return part.headers?.find((entry) => entry.name.toLowerCase() === name)?.value ?? ''
}

function summaryOf(body: unknown) {
  const parsed = Message.safeParse(body)
  if (!parsed.success) return null
  const { id, labelIds, snippet, internalDate, payload } = parsed.data
  const date = new Date(Number(internalDate))
  if (Number.isNaN(date.getTime())) return null
  return {
    payload,
    snippet: snippet.slice(0, 500),
    summary: {
      id,
      from: header(payload, 'from').slice(0, 300),
      subject: header(payload, 'subject').slice(0, 500),
      date: date.toISOString(),
      unread: labelIds.includes('UNREAD'),
    },
  }
}

export function parseGmailSummary(body: unknown): GmailListItem | null {
  const read = summaryOf(body)
  if (!read) return null
  const item = GmailListItemSchema.safeParse({ ...read.summary, snippet: read.snippet })
  return item.success ? item.data : null
}

/** UTF-8 quando os bytes permitem; senão, a codificação que a parte declara. */
function decode(part: Part): string {
  const bytes = Buffer.from(part.body?.data ?? '', 'base64url')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    const charset = /charset="?([^";\s]+)/i.exec(header(part, 'content-type'))?.[1]
    try {
      return new TextDecoder(charset).decode(bytes)
    } catch {
      return new TextDecoder().decode(bytes)
    }
  }
}

/** Partes de texto, na ordem. Entre versões do mesmo conteúdo, prefere a de texto puro. */
function contentOf(part: Part): GmailMessage['content'] {
  if (part.filename) return []
  if (part.parts) {
    const inner = part.parts.map(contentOf).filter((content) => content.length > 0)
    if (part.mimeType !== 'multipart/alternative') return inner.flat()
    return (
      inner.find((content) => content.every(({ kind }) => kind === 'text')) ?? inner.at(-1) ?? []
    )
  }
  if (part.mimeType !== 'text/plain' && part.mimeType !== 'text/html') return []
  const value = decode(part)
  if (!value.trim()) return []
  return [{ kind: part.mimeType === 'text/html' ? 'html' : 'text', value }]
}

function attachmentsOf(part: Part): string[] {
  if (part.filename) return [part.filename.slice(0, 300)]
  return (part.parts ?? []).flatMap(attachmentsOf)
}

export function parseGmailMessage(body: unknown): GmailMessage | null {
  const read = summaryOf(body)
  if (!read) return null
  let left = GMAIL_BODY_MAX
  let truncated = false
  const content = contentOf(read.payload).flatMap(({ kind, value }) => {
    const kept = value.slice(0, left)
    truncated ||= kept.length < value.length
    left -= kept.length
    return kept ? [{ kind, value: kept }] : []
  })
  const message = GmailMessageSchema.safeParse({
    ...read.summary,
    to: header(read.payload, 'to').slice(0, 1000),
    content,
    truncated,
    attachments: attachmentsOf(read.payload),
  })
  return message.success ? message.data : null
}
