import { describe, expect, it, vi } from 'vitest'
import type { Invite } from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { hashInviteToken } from '../domain/invites'
import type { Mailer } from './casa-menu.service'
import {
  createDigestService,
  createInviteEmailService,
  localClock,
  type DigestCounts,
} from './emails.service'

const NOW = new Date('2026-12-28T08:05:00Z')
const APP = 'https://app.example'
const mailerOf = (configured = true) => ({
  configured,
  send: vi.fn<Mailer['send']>(async () => {}),
})

describe('convite por e-mail', () => {
  const token = 'a'.repeat(43)
  const id = hashInviteToken(token)
  const invite: Invite = {
    workspaceId: 'ws1',
    emailLower: 'bia@example.com',
    role: 'viewer',
    status: 'pending',
    createdBy: 'ana',
    createdAt: NOW.toISOString(),
    expiresAt: '2027-01-04T08:05:00.000Z',
    acceptedBy: null,
    acceptedAt: null,
    casaPersonId: null,
    schemaVersion: 1,
  }
  const ana = { uid: 'ana', email: 'ana@example.com', emailVerified: true }

  function setup(over: Partial<Invite> = {}, configured = true) {
    const sent = new Set<string>()
    const mailer = mailerOf(configured)
    const service = createInviteEmailService({
      store: {
        role: async (_ws, uid) =>
          (({ ana: 'owner', edu: 'editor' })[uid] as 'owner' | undefined) ?? null,
        invite: async (key) => (key === id ? { ...invite, ...over } : null),
        reserveInvite: async (_uid, _day, key, cap) => {
          if (!sent.has(key) && sent.size >= cap) return false
          sent.add(key)
          return true
        },
        releaseInvite: async (_uid, _day, key) => void sent.delete(key),
      },
      mailer,
      now: () => NOW,
      appUrl: APP,
    })
    return { service, mailer, sent }
  }

  it('vai só ao endereço convidado, com o link e quem convidou', async () => {
    const { service, mailer } = setup()
    await service.send({ workspaceId: 'ws1', token }, ana)
    const [message, key] = mailer.send.mock.calls[0]!
    expect(message.to).toEqual(['bia@example.com'])
    expect(message.text).toContain(`${APP}/convite/${token}`)
    expect(message.text).toContain('ana@example.com convidou você')
    expect(message.text).toContain('vale até 04/01/2027')
    expect(key).toBe(`convite/${id}`)
    expect(key).not.toContain(token)
  })

  it.each([
    ['quem não é dono', { uid: 'edu' }, {}, true, 'space.forbidden'],
    ['quem é de fora', { uid: 'zoe' }, {}, true, 'space.forbidden'],
    [
      'remetente sem e-mail confirmado',
      { emailVerified: false },
      {},
      true,
      'mail.sender_unverified',
    ],
    ['serviço sem chave', {}, {}, false, 'mail.not_configured'],
    ['convite de outro espaço', {}, { workspaceId: 'ws2' }, true, 'invite.invalid'],
    ['convite revogado', {}, { status: 'revoked' as const }, true, 'invite.revoked'],
    ['convite usado', {}, { status: 'accepted' as const }, true, 'invite.already_used'],
    ['convite vencido', {}, { expiresAt: NOW.toISOString() }, true, 'invite.expired'],
  ])('não envia: %s', async (_name, caller, over, configured, code) => {
    const { service, mailer, sent } = setup(over, configured)
    await expect(
      service.send({ workspaceId: 'ws1', token }, { ...ana, ...caller }),
    ).rejects.toMatchObject({ code })
    expect(mailer.send).not.toHaveBeenCalled()
    expect(sent.size).toBe(0)
  })

  it('respeita o limite do dia; recusa certa o devolve, e dúvida não', async () => {
    const { service, mailer, sent } = setup()
    mailer.send.mockRejectedValueOnce(new DomainError('mail.refused'))
    await expect(service.send({ workspaceId: 'ws1', token }, ana)).rejects.toThrow()
    expect(sent.size).toBe(0)
    mailer.send.mockRejectedValueOnce(new Error('timeout'))
    await expect(service.send({ workspaceId: 'ws1', token }, ana)).rejects.toThrow('timeout')
    expect(sent.size).toBe(1)
    sent.clear()
    for (let n = 0; n < 10; n += 1) sent.add(`outro-${n}`)
    await expect(service.send({ workspaceId: 'ws1', token }, ana)).rejects.toMatchObject({
      code: 'mail.quota_exceeded',
    })
  })
})

describe('resumo diário', () => {
  const some: DigestCounts = { overdue: 2, today: 1, tomorrow: 0, documents: 1 }

  function setup(
    over: {
      now?: string
      zone?: string
      counts?: DigestCounts
      email?: string | null
      uids?: string[]
    } = {},
  ) {
    const days = new Map<string, string>()
    const mailer = mailerOf()
    const counts = vi.fn(async () => over.counts ?? some)
    const service = createDigestService({
      store: {
        subscribers: async () => (over.uids ?? ['ana']).map((uid) => ({ uid, hour: 8 })),
        timeZone: async () => over.zone ?? 'Europe/Lisbon',
        email: async (uid) => (over.email === undefined ? `${uid}@example.com` : over.email),
        reserveDay: async (uid, day) => {
          if (days.get(uid) === day) return false
          days.set(uid, day)
          return true
        },
        releaseDay: async (uid) => void days.delete(uid),
        counts,
      },
      mailer,
      now: () => (over.now ? new Date(over.now) : NOW),
      appUrl: APP,
    })
    return { service, mailer, counts, days }
  }

  it('envia uma vez por dia, só com contagens e com o caminho para desligar', async () => {
    const { service, mailer } = setup()
    expect(await service.run()).toEqual({ sent: 1, failed: 0 })
    expect(await service.run()).toEqual({ sent: 0, failed: 0 })
    expect(mailer.send).toHaveBeenCalledTimes(1)
    const [message, key] = mailer.send.mock.calls[0]!
    expect(message).toEqual({
      to: ['ana@example.com'],
      subject: 'Seu resumo de 28/12',
      text: [
        '2 tarefas atrasadas\n1 tarefa para hoje\n1 documento vencido ou perto do vencimento',
        `Abrir o LifeOS: ${APP}/hoje`,
        `Você recebe este resumo porque o ligou. Para desligar: ${APP}/configuracoes?grupo=emails`,
      ].join('\n\n'),
    })
    expect(key).toBe('resumo/ana/2026-12-28')
  })

  it.each([
    ['antes da hora', { now: '2026-12-28T07:59:00Z' }],
    ['três horas depois', { now: '2026-12-28T11:00:00Z' }],
    ['ainda madrugada no fuso da pessoa', { zone: 'America/Sao_Paulo' }],
    ['sem e-mail confirmado', { email: null }],
    ['nada a avisar', { counts: { overdue: 0, today: 0, tomorrow: 0, documents: 0 } }],
  ])('não envia: %s', async (_name, over) => {
    const { service, mailer } = setup(over)
    expect(await service.run()).toEqual({ sent: 0, failed: 0 })
    expect(mailer.send).not.toHaveBeenCalled()
  })

  it('usa o dia e a hora do fuso, também com a virada do dia', () => {
    expect(localClock(new Date('2026-12-28T23:30:00Z'), 'Asia/Tokyo')).toEqual({
      day: '2026-12-29',
      hour: 8,
    })
    expect(localClock(new Date('2026-12-28T00:10:00Z'), 'UTC').hour).toBe(0)
  })

  it('falha de uma pessoa não impede a outra; recusa e falha de leitura liberam o dia', async () => {
    const { service, mailer, counts, days } = setup({ uids: ['ana', 'bia'] })
    counts.mockRejectedValueOnce(new Error('firestore'))
    expect(await service.run()).toEqual({ sent: 1, failed: 1 })
    expect([...days.keys()]).toEqual(['bia'])
    mailer.send.mockRejectedValueOnce(new DomainError('mail.quota_exceeded'))
    expect(await service.run()).toEqual({ sent: 0, failed: 1 })
    expect(await service.run()).toEqual({ sent: 1, failed: 0 })
  })

  it('sem resposta do serviço, não tenta de novo no mesmo dia', async () => {
    const { service, mailer } = setup()
    mailer.send.mockRejectedValueOnce(new Error('timeout'))
    expect(await service.run()).toEqual({ sent: 0, failed: 1 })
    expect(await service.run()).toEqual({ sent: 0, failed: 0 })
  })
})
