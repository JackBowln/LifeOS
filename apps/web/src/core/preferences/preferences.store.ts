import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import {
  DEFAULT_PREFERENCES,
  parsePreferencesSafely,
  UserPreferencesSchema,
  type UserPreferences,
} from '@lifeos/contracts'
import { applyTheme, resolveTheme, systemPrefersDark, watchSystemDark } from '@/core/theme/theme'
import { loadRemotePreferences, saveRemotePreferences } from './preferences.remote'

/** Chave local das preferências. O script inline de index.html também a lê. */
export const PREFERENCES_STORAGE_KEY = 'lifeos.preferences.v1'

function readStorage(): unknown {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY)
    return raw === null ? null : JSON.parse(raw)
  } catch {
    return null
  }
}

function writeStorage(value: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(value))
  } catch {
    // Armazenamento indisponível (modo privado, cota cheia): a sessão segue com os valores em memória.
  }
}

/**
 * Preferências do usuário neste dispositivo. Na Fase 1 a mesma forma passa a ser
 * persistida por conta no backend; o contrato de dados não muda.
 */
export const usePreferencesStore = defineStore('preferences', () => {
  const prefs = ref<UserPreferences>(parsePreferencesSafely(readStorage()))
  const systemDark = ref(systemPrefersDark())

  /** Mudanças feitas enquanto a conta carrega: aplicadas por cima do que vier dela. */
  let loadingRemote = false
  let pending: Partial<UserPreferences> = {}

  const resolvedTheme = computed(() => resolveTheme(prefs.value.theme, systemDark.value))

  function update(patch: Partial<Omit<UserPreferences, 'schemaVersion'>>): void {
    prefs.value = UserPreferencesSchema.parse({ ...prefs.value, ...patch })
    if (loadingRemote) pending = { ...pending, ...patch }
  }

  function reset(): void {
    prefs.value = { ...DEFAULT_PREFERENCES }
  }

  function toggleSidebar(): void {
    update({ sidebarCollapsed: !prefs.value.sidebarCollapsed })
  }

  // Conta ativa: além do localStorage, as preferências são gravadas na conta (users/{uid}/preferences).
  const remoteUid = ref<string | null>(null)
  let lastRemoteJson = ''

  watch(
    prefs,
    (value) => {
      writeStorage(value)
      const uid = remoteUid.value
      const json = JSON.stringify(value)
      if (uid && !loadingRemote && json !== lastRemoteJson) {
        lastRemoteJson = json
        void saveRemotePreferences(uid, value).catch(() => {
          // Falha de rede: o valor local continua válido e será enviado na próxima alteração.
          lastRemoteJson = ''
        })
      }
    },
    { deep: true },
  )

  /** Ao entrar: a conta vence o dispositivo, menos no que a pessoa mudou durante o carregamento. */
  async function bindRemote(uid: string): Promise<void> {
    remoteUid.value = uid
    loadingRemote = true
    pending = {}
    try {
      const remote = await loadRemotePreferences(uid)
      if (remoteUid.value !== uid) return
      lastRemoteJson = remote ? JSON.stringify(remote) : ''
      if (Object.keys(pending).length > 0) {
        prefs.value = UserPreferencesSchema.parse({ ...(remote ?? prefs.value), ...pending })
      } else if (remote) {
        prefs.value = remote
      }
    } catch {
      // Sem acesso à conta agora: mantém as preferências locais.
    } finally {
      if (remoteUid.value === uid) loadingRemote = false
    }
  }

  /** Saiu da conta: filtros, colunas e metas são dela, e a próxima conta não os herda. Fica só o tema. */
  function unbindRemote(): void {
    remoteUid.value = null
    loadingRemote = false
    lastRemoteJson = ''
    prefs.value = { ...DEFAULT_PREFERENCES, theme: prefs.value.theme }
  }
  watch(resolvedTheme, (theme) => applyTheme(theme), { immediate: true })

  let stopSystemWatch: (() => void) | undefined
  function startSystemThemeSync(): void {
    stopSystemWatch ??= watchSystemDark((prefersDark) => {
      systemDark.value = prefersDark
    })
  }
  function stopSystemThemeSync(): void {
    stopSystemWatch?.()
    stopSystemWatch = undefined
  }

  return {
    prefs,
    resolvedTheme,
    update,
    reset,
    toggleSidebar,
    bindRemote,
    unbindRemote,
    startSystemThemeSync,
    stopSystemThemeSync,
  }
})
