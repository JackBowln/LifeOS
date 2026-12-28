import { describe, expect, it } from 'vitest'
import { GMAIL_BODY_MAX } from '@lifeos/contracts'
import { gmailDraftRequest, gmailListPath, parseGmailMessage } from './gmail'

const data = (text: string, encoding: BufferEncoding = 'utf8') => ({
  data: Buffer.from(text, encoding).toString('base64url'),
})
const read = (payload: object) =>
  parseGmailMessage({ id: 'm1', internalDate: '1797757200000', payload })

describe('lista do Gmail', () => {
  it('sem busca, só a caixa de entrada; a busca vai codificada e procura em tudo', () => {
    expect(gmailListPath({ query: '', pageToken: null })).toContain('labelIds=INBOX')
    const path = gmailListPath({ query: 'from:bia&q=x', pageToken: 'p2' })
    const params = new URL(path, 'https://x').searchParams
    expect(params.getAll('q')).toEqual(['from:bia&q=x'])
    expect(params.get('labelIds')).toBeNull()
    expect(params.get('pageToken')).toBe('p2')
  })
})

describe('mensagem do Gmail', () => {
  it('prefere o texto puro, soma as partes e só cita os anexos', () => {
    const message = read({
      mimeType: 'multipart/mixed',
      parts: [
        {
          mimeType: 'multipart/alternative',
          parts: [
            { mimeType: 'text/plain', body: data('Olá') },
            { mimeType: 'text/html', body: data('<p>Olá</p>') },
          ],
        },
        { mimeType: 'text/plain', filename: 'nota.txt', body: data('segredo') },
        { mimeType: 'text/plain', body: data('Rodapé') },
      ],
    })
    expect(message?.content.map(({ value }) => value)).toEqual(['Olá', 'Rodapé'])
    expect(message?.attachments).toEqual(['nota.txt'])
  })

  it('texto puro vazio não esconde a versão em HTML', () => {
    const message = read({
      mimeType: 'multipart/alternative',
      parts: [
        { mimeType: 'text/plain', body: data(' \n') },
        { mimeType: 'text/html', body: data('<b>Oi</b>') },
      ],
    })
    expect(message?.content).toEqual([{ kind: 'html', value: '<b>Oi</b>' }])
  })

  it('usa a codificação declarada quando os bytes não são UTF-8', () => {
    const message = read({
      mimeType: 'text/plain',
      headers: [{ name: 'Content-Type', value: 'text/plain; charset="iso-8859-1"' }],
      body: data('Ação', 'latin1'),
    })
    expect(message?.content[0]?.value).toBe('Ação')
  })

  it('corta o corpo longo e avisa; resposta fora do formato vira nula', () => {
    const message = read({ mimeType: 'text/plain', body: data('a'.repeat(GMAIL_BODY_MAX + 1)) })
    expect(message?.content[0]?.value).toHaveLength(GMAIL_BODY_MAX)
    expect(message?.truncated).toBe(true)
    expect(parseGmailMessage({ id: 'm1' })).toBeNull()
  })
})

describe('rascunho do Gmail', () => {
  const mimeOf = (draft: Parameters<typeof gmailDraftRequest>[0]) => {
    const { body } = gmailDraftRequest(draft, 't')
    const { raw } = (JSON.parse(body!) as { message: { raw: string } }).message
    const [head = '', content = ''] = Buffer.from(raw, 'base64url').toString().split('\r\n\r\n')
    return { head, text: Buffer.from(content, 'base64').toString() }
  }

  it('acentos e emojis passam inteiros, em linhas curtas', () => {
    const subject = 'Reunião de família 👨‍👩‍👧 '.repeat(6).trim()
    const { head, text } = mimeOf({
      to: ['a@example.com', 'b@example.com'],
      subject,
      body: 'Olá\nTudo bem?',
    })
    const words = [...head.matchAll(/=\?UTF-8\?B\?([^?]*)\?=/g)]
    expect(words.map(([, word]) => Buffer.from(word!, 'base64').toString()).join('')).toBe(subject)
    expect(words.every(([word]) => word.length <= 75)).toBe(true)
    expect(head).toContain('To: a@example.com,\r\n b@example.com')
    expect(text).toBe('Olá\r\nTudo bem?')
  })

  it('assunto com quebra de linha não cria outro cabeçalho', () => {
    const { head } = mimeOf({ to: [], subject: 'Oi\r\nBcc: x@example.com', body: '' })
    expect(head).not.toMatch(/^(Bcc|To):/m)
  })
})
