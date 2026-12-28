import { describe, expect, it } from 'vitest'
import { GmailDraftInputSchema, GmailMessageIdSchema } from './gmail'

describe('entradas do Gmail', () => {
  it('o identificador não pode mudar o endereço da chamada', () => {
    expect(GmailMessageIdSchema.safeParse('18c2f0a9b7e6d5c4').success).toBe(true)
    for (const id of ['', '../drafts/send', 'a/trash', 'a?x=1', 'a%2Fb']) {
      expect(GmailMessageIdSchema.safeParse(id).success, id).toBe(false)
    }
  })

  it('o rascunho recusa endereço inválido, cabeçalho escondido e tudo vazio', () => {
    const draft = { to: ['bia@example.com'], subject: 'Oi', body: '' }
    expect(GmailDraftInputSchema.safeParse(draft).success).toBe(true)
    expect(GmailDraftInputSchema.safeParse({ ...draft, to: [] }).success).toBe(true)
    for (const wrong of [
      { to: ['bia'] },
      { to: ['bia@example.com\r\nBcc: x@example.com'] },
      { subject: 'Oi\r\nBcc: x@example.com' },
      { to: [], subject: ' ', body: ' ' },
    ]) {
      expect(GmailDraftInputSchema.safeParse({ ...draft, ...wrong }).success).toBe(false)
    }
  })
})
