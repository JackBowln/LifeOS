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

  const resolvedTheme = computed(() => resolveTheme(prefs.value.theme, systemDark.value))

  function update(patch: Partial<Omit<UserPreferences, 'schemaVersion'>>): void {
    prefs.value = UserPreferencesSchema.parse({ ...prefs.value, ...patch })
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
      if (uid && json !== lastRemoteJson) {
        lastRemoteJson = json
        void saveRemotePreferences(uid, value).catch(() => {
          // Falha de rede: o valor local continua válido e será enviado na próxima alteração.
          lastRemoteJson = ''
        })
      }
    },
    { deep: true },
  )

  /** Ao entrar: a conta vence o dispositivo. Sem preferências na conta, envia as locais. */
  async function bindRemote(uid: string): Promise<void> {
    remoteUid.value = uid
    try {
      const remote = await loadRemotePreferences(uid)
      if (remote) {
        prefs.value = remote
        lastRemoteJson = JSON.stringify(remote)
      } else {
        lastRemoteJson = ''
      }
    } catch {
      // Sem acesso à conta agora: mantém as preferências locais.
    }
  }

  function unbindRemote(): void {
    remoteUid.value = null
    lastRemoteJson = ''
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
