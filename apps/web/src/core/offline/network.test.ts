import { afterEach, expect, it, vi } from 'vitest'
import { isUnreachable, withinReach } from './network'

afterEach(() => vi.useRealTimers())

it('gravação sem resposta desiste como servidor fora de alcance; recusa passa como veio', async () => {
  vi.useFakeTimers()
  const waiting = withinReach(new Promise(() => undefined)).catch(isUnreachable)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(await waiting).toBe(true)
  await expect(withinReach(Promise.resolve('ok'))).resolves.toBe('ok')
  const refused = Object.assign(new Error('não'), { code: 'permission-denied' })
  await expect(withinReach(Promise.reject(refused))).rejects.toBe(refused)
})
