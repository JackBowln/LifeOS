import { afterEach, expect, it, vi } from 'vitest'
import { isOnline, isUnreachable, withinReach } from './network'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('percebe a volta da rede mesmo sem o evento do navegador', () => {
  const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  window.dispatchEvent(new Event('offline'))
  expect(isOnline.value).toBe(false)
  onLine.mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(isOnline.value).toBe(true)
})

it('gravação sem resposta desiste como servidor fora de alcance; recusa passa como veio', async () => {
  vi.useFakeTimers()
  const waiting = withinReach(new Promise(() => undefined)).catch(isUnreachable)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(await waiting).toBe(true)
  await expect(withinReach(Promise.resolve('ok'))).resolves.toBe('ok')
  const refused = Object.assign(new Error('não'), { code: 'permission-denied' })
  await expect(withinReach(Promise.reject(refused))).rejects.toBe(refused)
})
