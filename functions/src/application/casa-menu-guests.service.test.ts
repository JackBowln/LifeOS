import { describe, expect, it, vi } from 'vitest'
import { CASA_MENU_GUESTS_MAX } from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { createMenuGuestService, type StoredGuest } from './casa-menu-guests.service'
import type { Mailer } from './casa-menu.service'

const DAY = 86_400_000
const ana = { uid: 'ana', email: 'ana@example.com', emailVerified: true }
const ws = { workspaceId: 'ws1' }
const email = 'vizinha@example.com'

function setup({ configured = true } = {}) {
  let at = Date.parse('2027-01-02T10:00:00Z')
  let tokens = 0
  const guests = new Map<string, StoredGuest>()
  const quota = new Set<string>()
  const mail = vi.fn<Mailer['send']>(async () => {})
  const service = createMenuGuestService({
    store: {
      role: async (_ws, uid) => (uid === 'ana' ? 'owner' : uid === 'edu' ? 'editor' : null),
      guests: async (id) => [...guests.values()].filter((guest) => guest.workspaceId === id),
      guest: async (token) => guests.get(token) ?? null,
      addGuest: async (guest) => {
        const same = [...guests.values()].find((entry) => entry.email === guest.email)
        if (!same) guests.set(guest.token, guest)
        return same ?? guest
      },
      answer: async (token, state, answeredAt) => {
        const guest = guests.get(token)
        if (guest) guests.set(token, { ...guest, state, answeredAt })
        return Boolean(guest)
      },
      removeGuest: async (token) => void guests.delete(token),
      reserveInvite: async (_uid, _day, id, cap) =>
        quota.has(id) || (quota.size < cap && Boolean(quota.add(id))),
      releaseInvite: async (_uid, _day, id) => void quota.delete(id),
    },
    mailer: { configured, send: mail },
    now: () => new Date(at),
    appUrl: 'https://app.example',
    newToken: () => `token${(tokens += 1)}`,
  })
  return { service, mail, guests, pass: (ms: number) => void (at += ms) }
}

describe('cardápio para quem não tem conta (LIFE-83)', () => {
  it('convidar só envia o pedido: a pessoa confirma, sai e volta pelo próprio link', async () => {
    const { service, mail } = setup()
    const result = await service.manage({ ...ws, add: email }, ana)
    // O dono não recebe o token: com ele, confirmaria no lugar da pessoa.
    expect(result).toEqual({ guests: [{ email, state: 'invited' }] })
    expect(mail.mock.calls[0]![0]).toMatchObject({ to: [email] })
    expect(mail.mock.calls[0]![0].text).toContain('https://app.example/cardapio-email#token1')
    expect(mail.mock.calls[0]![1]).not.toContain('token1')

    expect(await service.choose('token1')).toEqual({ state: 'invited' })
    expect(await service.choose('token1', true)).toEqual({ state: 'confirmed' })
    expect(await service.choose('token1', false)).toEqual({ state: 'left' })

    // Quem saiu não recebe outro convite, nem se o dono tentar remover e convidar.
    await service.manage({ ...ws, remove: email }, ana)
    await expect(service.manage({ ...ws, add: email }, ana)).rejects.toMatchObject({
      code: 'casa.guest_left',
    })
    expect(mail).toHaveBeenCalledTimes(1)
    expect(await service.choose('token1', true)).toEqual({ state: 'confirmed' })
  })

  it('só o dono, com e-mail confirmado e o serviço ligado, convida', async () => {
    const { service, guests } = setup()
    const add = { ...ws, add: email }
    for (const uid of ['edu', 'zoe'])
      await expect(service.manage(add, { ...ana, uid })).rejects.toMatchObject({
        code: 'space.forbidden',
      })
    await expect(service.manage(add, { ...ana, emailVerified: false })).rejects.toMatchObject({
      code: 'mail.sender_unverified',
    })
    await expect(setup({ configured: false }).service.manage(add, ana)).rejects.toMatchObject({
      code: 'mail.not_configured',
    })
    expect(guests.size).toBe(0)
  })

  it('removida pelo dono, ou sem resposta em 7 dias, o link para de valer', async () => {
    const { service, guests, pass } = setup()
    await service.manage({ ...ws, add: email }, ana)
    await service.manage({ ...ws, remove: email }, ana)
    await expect(service.choose('token1', true)).rejects.toMatchObject({
      code: 'casa.link_invalid',
    })
    await service.manage({ ...ws, add: email }, ana)
    pass(7 * DAY)
    await expect(service.choose('token2', true)).rejects.toMatchObject({
      code: 'casa.link_invalid',
    })
    expect(await service.manage(ws, ana)).toEqual({ guests: [] })
    await service.manage({ ...ws, add: 'outra@example.com' }, ana)
    expect([...guests.values()].map((guest) => guest.email)).toEqual(['outra@example.com'])
  })

  it('recusa certa não guarda o endereço; na dúvida, repetir usa o mesmo link', async () => {
    const { service, mail, guests } = setup()
    mail.mockRejectedValueOnce(new DomainError('mail.refused'))
    await expect(service.manage({ ...ws, add: email }, ana)).rejects.toThrow()
    expect(guests.size).toBe(0)
    mail.mockRejectedValueOnce(new Error('timeout'))
    await expect(service.manage({ ...ws, add: email }, ana)).rejects.toThrow('timeout')
    await service.manage({ ...ws, add: email }, ana)
    expect(mail.mock.calls[2]).toEqual(mail.mock.calls[1])
  })

  it('limita convites por dia e pessoas por espaço', async () => {
    const { service, guests, pass } = setup()
    const add = (n: number) => service.manage({ ...ws, add: `p${n}@example.com` }, ana)
    for (let n = 0; n < 10; n += 1) await add(n)
    await expect(add(10)).rejects.toMatchObject({ code: 'mail.quota_exceeded' })
    expect(guests.size).toBe(10)
    for (let n = 0; n < CASA_MENU_GUESTS_MAX - 10; n += 1)
      guests.set(`x${n}`, { ...guests.get('token1')!, token: `x${n}`, email: `x${n}@example.com` })
    pass(1000)
    await expect(add(11)).rejects.toMatchObject({ code: 'casa.guests_full' })
  })
})
