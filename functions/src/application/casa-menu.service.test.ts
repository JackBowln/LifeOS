import { describe, expect, it, vi } from 'vitest'
import {
  CasaMenuSchema,
  SendMenuInputSchema,
  type CasaMenu,
  type CasaMenuSend,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { createResendMailer } from '../infrastructure/resend'
import { createCasaMenuService, menuEmail, type Mailer } from './casa-menu.service'

const NOW = new Date('2026-12-22T10:00:00Z')
const day = (dish = '', note = '') => ({ dish, note })
const menu: CasaMenu = {
  id: '2026-12-21',
  workspaceId: 'ws1',
  days: [day('Sopa'), day('Massa', 'dobrar'), day(), day(), day(), day(), day('Assado')],
  ingredients: 'Batata: 2 kg',
  prep: '',
  schemaVersion: 1,
  createdBy: 'bob',
  updatedBy: 'bob',
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
  version: 0,
}
const input = { workspaceId: 'ws1', weekStart: menu.id, requestId: 'r1' }

function setup(
  over: {
    emails?: string[]
    guests?: { email: string; token: string }[]
    menu?: CasaMenu | null
    configured?: boolean
  } = {},
) {
  const sends = new Map<string, CasaMenuSend>()
  const mail = vi.fn<Mailer['send']>(async () => {})
  const roles: Record<string, 'editor' | 'viewer'> = { bob: 'editor', carol: 'viewer' }
  const service = createCasaMenuService({
    store: {
      role: async (_ws, uid) => roles[uid] ?? null,
      menu: async () => (over.menu === undefined ? menu : over.menu),
      memberEmails: async () => over.emails ?? ['a@example.com', 'b@example.com'],
      confirmedGuests: async () => over.guests ?? [],
      reserveSend: async (send, since, cap) => {
        const existing = sends.get(send.id)
        if (existing) return existing
        if ([...sends.values()].filter((s) => s.requestedAt > since).length >= cap) return null
        sends.set(send.id, send)
        return send
      },
      finishSend: async (send) => void sends.set(send.id, send),
      cancelSend: async (send) => void sends.delete(send.id),
    },
    mailer: { configured: over.configured ?? true, send: mail },
    now: () => NOW,
    appUrl: 'https://app.example',
  })
  return { service, mail, sends }
}

describe('envio do cardápio (LIFE-63)', () => {
  it('monta o e-mail só com o que está gravado, com a data de cada dia', () => {
    expect(menuEmail(menu)).toEqual({
      subject: 'Cardápio da semana (21/12 a 27/12)',
      text: [
        'Cardápio da semana (21/12 a 27/12)',
        'Segunda-feira (21/12): Sopa\nTerça-feira (22/12): Massa — dobrar\nDomingo (27/12): Assado',
        'Ingredientes\nBatata: 2 kg',
      ].join('\n\n'),
    })
  })

  it('envia uma vez, mesmo com o pedido repetido', async () => {
    const { service, mail, sends } = setup()
    expect(await service.send(input, 'bob')).toEqual({ recipients: 2 })
    expect(await service.send(input, 'bob')).toEqual({ recipients: 2 })
    expect(mail).toHaveBeenCalledTimes(1)
    expect(mail.mock.calls[0]![1]).toBe('ws1/r1')
    expect(sends.get('r1')!.sentAt).toBe(NOW.toISOString())
    expect(JSON.stringify([...sends.values()])).not.toContain('@')
  })

  it('quem não tem conta recebe com o link de saída, e um endereço repetido recebe uma vez', async () => {
    const { service, mail } = setup({
      emails: ['a@example.com'],
      guests: [
        { email: 'a@example.com', token: 't1' },
        { email: 'z@example.com', token: 't2' },
      ],
    })
    expect(await service.send(input, 'bob')).toEqual({ recipients: 2 })
    const { to, footers } = mail.mock.calls[0]![0]
    expect(to).toEqual(['a@example.com', 'z@example.com'])
    expect(footers!.get('z@example.com')).toContain('https://app.example/cardapio-email#t2')
  })

  it.each([
    ['carol', {}, 'space.forbidden'],
    ['mallory', {}, 'space.forbidden'],
    ['bob', { configured: false }, 'mail.not_configured'],
    ['bob', { menu: null }, 'casa.menu_missing'],
    ['bob', { emails: [] }, 'mail.no_recipients'],
  ])('recusa sem enviar: %s %o', async (uid, over, code) => {
    const { service, mail, sends } = setup(over)
    await expect(service.send(input, uid)).rejects.toMatchObject({ code })
    expect(mail).not.toHaveBeenCalled()
    expect(sends.size).toBe(0)
  })

  it('recusa certa libera o limite; falha sem resposta mantém a reserva e pode repetir', async () => {
    const { service, mail, sends } = setup()
    mail.mockRejectedValueOnce(new DomainError('mail.refused'))
    await expect(service.send(input, 'bob')).rejects.toMatchObject({ code: 'mail.refused' })
    expect(sends.size).toBe(0)
    mail.mockRejectedValueOnce(new Error('timeout'))
    await expect(service.send(input, 'bob')).rejects.toThrow('timeout')
    expect(sends.get('r1')!.sentAt).toBeNull()
    expect(await service.send(input, 'bob')).toEqual({ recipients: 2 })
  })

  it('limita a cinco envios por dia', async () => {
    const { service } = setup()
    for (let n = 1; n <= 5; n += 1) await service.send({ ...input, requestId: `r${n}` }, 'bob')
    await expect(service.send({ ...input, requestId: 'r6' }, 'bob')).rejects.toMatchObject({
      code: 'mail.quota_exceeded',
    })
  })

  it('a semana é sempre uma segunda-feira, com sete dias', () => {
    expect(SendMenuInputSchema.safeParse(input).success).toBe(true)
    expect(SendMenuInputSchema.safeParse({ ...input, weekStart: '2026-12-22' }).success).toBe(false)
    expect(CasaMenuSchema.safeParse(menu).success).toBe(true)
    expect(CasaMenuSchema.safeParse({ ...menu, days: menu.days.slice(1) }).success).toBe(false)
  })
})

describe('Resend', () => {
  const message = { to: ['a@example.com', 'b@example.com'], subject: 'S', text: 'T' }

  it('manda um e-mail por pessoa, com chave contra repetição', async () => {
    const request = vi.fn<typeof fetch>(async () => new Response('{}'))
    await createResendMailer('chave-de-teste', request).send(message, 'ws1/r1')
    const [url, options] = request.mock.calls[0]!
    expect(url).toBe('https://api.resend.com/emails/batch')
    expect(options!.headers).toMatchObject({ 'Idempotency-Key': 'ws1/r1' })
    const body = JSON.parse(options!.body as string) as { to: string }[]
    expect(body.map(({ to }) => to)).toEqual(message.to)
  })

  it('o fim do texto de uma pessoa não aparece no e-mail das outras', async () => {
    const request = vi.fn<typeof fetch>(async () => new Response('{}'))
    const footers = new Map([['b@example.com', 'sair: B']])
    await createResendMailer('x', request).send({ ...message, footers }, 'k')
    const body = JSON.parse(request.mock.calls[0]![1]!.body as string) as { text: string }[]
    expect(body.map(({ text }) => text)).toEqual(['T', 'T\n\nsair: B'])
  })

  it.each([
    [401, 'mail.not_configured'],
    [403, 'mail.refused'],
    [429, 'mail.quota_exceeded'],
  ])('traduz a resposta %i', async (status, code) => {
    const mailer = createResendMailer('x', async () => new Response('a@example.com', { status }))
    await expect(mailer.send(message, 'k')).rejects.toMatchObject({ code })
  })

  it('erro do serviço não é tratado como recusa, nem mostra endereços', async () => {
    const mailer = createResendMailer('x', async () => new Response('a@b.c', { status: 500 }))
    await expect(mailer.send(message, 'k')).rejects.toThrow(/^resend\.error\.500$/)
    expect(createResendMailer('').configured).toBe(false)
  })
})
