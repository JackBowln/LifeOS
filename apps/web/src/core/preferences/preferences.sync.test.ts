import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { DEFAULT_PREFERENCES, type UserPreferences } from '@lifeos/contracts'
import { loadRemotePreferences, saveRemotePreferences } from './preferences.remote'
import { usePreferencesStore } from './preferences.store'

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
