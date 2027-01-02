import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { DEFAULT_PREFERENCES, type UserPreferences } from '@lifeos/contracts'
import { loadRemotePreferences, saveRemotePreferences } from './preferences.remote'
import { PREFERENCES_PENDING_KEY, usePreferencesStore } from './preferences.store'

vi.mock('./preferences.remote', () => ({
  loadRemotePreferences: vi.fn(),
  saveRemotePreferences: vi.fn(() => Promise.resolve()),
}))

describe('mudança feita enquanto a conta carrega', () => {
  let answer: (remote: UserPreferences | null) => void
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.mocked(saveRemotePreferences).mockClear()
    vi.mocked(loadRemotePreferences).mockReturnValue(new Promise((resolve) => (answer = resolve)))
  })

  it('mantém a mudança, preserva o resto da conta e grava uma vez', async () => {
    const store = usePreferencesStore()
    const bound = store.bindRemote('u1')
    store.update({ theme: 'dark' })
    await flushPromises()
    expect(saveRemotePreferences).not.toHaveBeenCalled()
    answer({ ...DEFAULT_PREFERENCES, currency: 'BRL' })
    await bound
    await flushPromises()
    expect(store.prefs).toMatchObject({ theme: 'dark', currency: 'BRL' })
    expect(saveRemotePreferences).toHaveBeenCalledOnce()
    expect(saveRemotePreferences).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ theme: 'dark', currency: 'BRL' }),
    )
  })

  it('conta sem preferências recebe a mudança', async () => {
    const store = usePreferencesStore()
    const bound = store.bindRemote('u1')
    store.update({ theme: 'dark' })
    answer(null)
    await bound
    await flushPromises()
    expect(saveRemotePreferences).toHaveBeenCalledOnce()
  })

  it('depois de sair, a próxima conta não herda nada além do tema', async () => {
    const store = usePreferencesStore()
    const bound = store.bindRemote('u1')
    answer({ ...DEFAULT_PREFERENCES, theme: 'dark', currency: 'BRL' })
    await bound
    store.unbindRemote()
    await flushPromises()
    expect(store.prefs).toEqual({ ...DEFAULT_PREFERENCES, theme: 'dark' })
    expect(localStorage.getItem('lifeos.preferences.v1')).not.toContain('BRL')
    expect(saveRemotePreferences).not.toHaveBeenCalled()
  })

  it('sem mudança, a conta vence o dispositivo e nada é gravado', async () => {
    const store = usePreferencesStore()
    const bound = store.bindRemote('u1')
    answer({ ...DEFAULT_PREFERENCES, theme: 'light' })
    await bound
    await flushPromises()
    expect(store.prefs.theme).toBe('light')
    expect(saveRemotePreferences).not.toHaveBeenCalled()
  })
})

describe('mudança que a conta ainda não confirmou (LIFE-89)', () => {
  const account = (over: Partial<UserPreferences> = {}) => ({ ...DEFAULT_PREFERENCES, ...over })
  /** Abre o app de novo neste aparelho, com o que a conta tem. */
  async function open(uid: string, remote: UserPreferences) {
    setActivePinia(createPinia())
    vi.mocked(loadRemotePreferences).mockResolvedValue(remote)
    const store = usePreferencesStore()
    await store.bindRemote(uid)
    await flushPromises()
    return store
  }
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(saveRemotePreferences).mockReset().mockResolvedValue()
  })

  it.each([
    ['ficou no caminho', () => new Promise<void>(() => {})],
    ['falhou', () => Promise.reject(new Error('sem rede'))],
  ])('a gravação %s: a mudança volta ao recarregar, com o resto da conta', async (_nome, save) => {
    vi.mocked(saveRemotePreferences).mockImplementationOnce(save)
    const before = await open('u1', account())
    before.update({ currency: 'BRL' })
    await flushPromises()

    const after = await open('u1', account({ theme: 'dark' }))
    expect(after.prefs).toMatchObject({ currency: 'BRL', theme: 'dark' })
    expect(saveRemotePreferences).toHaveBeenLastCalledWith(
      'u1',
      expect.objectContaining({ currency: 'BRL', theme: 'dark' }),
    )
    // Confirmada: daqui em diante outro aparelho vence.
    expect((await open('u1', account({ currency: 'USD' }))).prefs.currency).toBe('USD')
  })

  it('uma gravação antiga que termina não dá por enviada a mudança mais nova', async () => {
    let finish = () => {}
    vi.mocked(saveRemotePreferences)
      .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
      .mockReturnValueOnce(new Promise(() => {}))
    const store = await open('u1', account())
    store.update({ currency: 'BRL' })
    await flushPromises()
    store.update({ theme: 'dark' })
    await flushPromises()
    finish()
    await flushPromises()
    expect((await open('u1', account({ currency: 'BRL' }))).prefs.theme).toBe('dark')
  })

  it('não passa para outra conta, nem sobrevive à saída ou a um valor inválido', async () => {
    vi.mocked(saveRemotePreferences).mockReturnValue(new Promise(() => {}))
    ;(await open('u1', account())).update({ currency: 'BRL' })
    await flushPromises()
    expect((await open('u2', account())).prefs.currency).toBe('EUR')

    const store = await open('u1', account())
    store.update({ currency: 'BRL' })
    store.unbindRemote()
    expect(localStorage.getItem(PREFERENCES_PENDING_KEY)).toBeNull()

    localStorage.setItem(
      PREFERENCES_PENDING_KEY,
      JSON.stringify({ uid: 'u1', patch: { theme: 'neon' } }),
    )
    expect((await open('u1', account({ theme: 'light' }))).prefs.theme).toBe('light')
  })
})
