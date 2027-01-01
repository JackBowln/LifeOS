import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { limitAuthStart } from './quick-start'

const LOOKUP = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup'
const hang = (_: unknown, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) =>
    init?.signal?.addEventListener('abort', () => reject(new Error('interrompido'))),
  )

describe('início do login com servidor mudo', () => {
  const original = window.fetch
  beforeEach(() => void (window.fetch = vi.fn(hang)))
  afterEach(() => void (window.fetch = original))

  it('desiste do pedido de login e avisa que precisa confirmar depois', async () => {
    const mock = window.fetch
    const undo = limitAuthStart(20)
    await expect(window.fetch(LOOKUP, { method: 'POST' })).rejects.toThrow('interrompido')
    expect(undo()).toBe(true)
    expect(window.fetch).toBe(mock)
  })

  it('não mexe em outros pedidos nem no que responde a tempo', async () => {
    const answer = new Response('ok')
    const mock = vi.fn().mockResolvedValue(answer)
    window.fetch = mock
    const undo = limitAuthStart(1000)
    await window.fetch('https://firestore.googleapis.com/x', { method: 'POST' })
    expect(mock).toHaveBeenLastCalledWith(expect.anything(), { method: 'POST' })
    await expect(window.fetch(LOOKUP)).resolves.toBe(answer)
    expect(undo()).toBe(false)
  })
})
