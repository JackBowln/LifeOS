import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { usePreferencesStore, PREFERENCES_STORAGE_KEY } from './preferences.store'

describe('preferences store', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setActivePinia(createPinia())
    document.documentElement.classList.remove('dark')
  })

  it('começa com os padrões PT-BR, Europe/Lisbon e EUR', () => {
    const store = usePreferencesStore()
    expect(store.prefs).toMatchObject({
      locale: 'pt-BR',
      timeZone: 'Europe/Lisbon',
      currency: 'EUR',
      theme: 'system',
    })
  })

  it('persiste alterações no localStorage e as recupera', async () => {
    const store = usePreferencesStore()
    store.update({ theme: 'dark', currency: 'BRL' })
    await nextTick()

    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY)
    expect(raw).not.toBeNull()

    setActivePinia(createPinia())
    const restored = usePreferencesStore()
    expect(restored.prefs.theme).toBe('dark')
    expect(restored.prefs.currency).toBe('BRL')
  })

  it('ignora valores corrompidos no armazenamento e usa os padrões', () => {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, '{"theme":"neon"')
    const store = usePreferencesStore()
    expect(store.prefs.theme).toBe('system')
  })

  it('rejeita atualizações inválidas sem alterar o estado', () => {
    const store = usePreferencesStore()
    expect(() => store.update({ timeZone: 'Marte/Olympus' })).toThrow()
    expect(store.prefs.timeZone).toBe('Europe/Lisbon')
  })

  it('aplica o tema escuro na raiz ao escolher "dark"', async () => {
    const store = usePreferencesStore()
    store.update({ theme: 'dark' })
    await nextTick()
    expect(store.resolvedTheme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
