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
/** O que mudou aqui e a conta ainda não confirmou: `{ uid, patch }` (LIFE-89). */
export const PREFERENCES_PENDING_KEY = 'lifeos.preferences.pendente.v1'

type PreferencesPatch = Partial<Omit<UserPreferences, 'schemaVersion'>>

function readStorage(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key)
    return raw === null ? null : JSON.parse(raw)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Armazenamento indisponível (modo privado, cota cheia): a sessão segue com os valores em memória.
  }
}

/**
 * Preferências do usuário neste dispositivo. Na Fase 1 a mesma forma passa a ser
 * persistida por conta no backend; o contrato de dados não muda.
 */
export const usePreferencesStore = defineStore('preferences', () => {
  const prefs = ref<UserPreferences>(parsePreferencesSafely(readStorage(PREFERENCES_STORAGE_KEY)))
  const systemDark = ref(systemPrefersDark())

  let loadingRemote = false
  /** Mudanças que a conta ainda não confirmou: aplicadas por cima do que vier dela. */
  let pending: PreferencesPatch = {}

  function setPending(uid: string, patch: PreferencesPatch): void {
    pending = patch
    writeStorage(PREFERENCES_PENDING_KEY, Object.keys(patch).length > 0 ? { uid, patch } : null)
  }

  /** O que ficou por enviar antes de recarregar, só se for desta conta e ainda couber no contrato. */
  function storedPending(uid: string): PreferencesPatch {
    const stored = readStorage(PREFERENCES_PENDING_KEY) as { uid?: unknown; patch?: object } | null
    if (stored?.uid !== uid) return {}
    return UserPreferencesSchema.safeParse({ ...prefs.value, ...stored.patch }).success
      ? (stored.patch as PreferencesPatch)
      : {}
  }

  const resolvedTheme = computed(() => resolveTheme(prefs.value.theme, systemDark.value))

  function update(patch: PreferencesPatch): void {
    prefs.value = UserPreferencesSchema.parse({ ...prefs.value, ...patch })
    if (remoteUid.value) setPending(remoteUid.value, { ...pending, ...patch })
  }

  function reset(): void {
    update(DEFAULT_PREFERENCES)
  }

  function toggleSidebar(): void {
    update({ sidebarCollapsed: !prefs.value.sidebarCollapsed })
  }

  // Conta ativa: além do localStorage, as preferências são gravadas na conta (users/{uid}/preferences).
  const remoteUid = ref<string | null>(null)
  let lastRemoteJson = ''
  let saves = 0

  watch(
    prefs,
    (value) => {
      writeStorage(PREFERENCES_STORAGE_KEY, value)
      const uid = remoteUid.value
      const json = JSON.stringify(value)
      if (uid && !loadingRemote && json !== lastRemoteJson) {
        lastRemoteJson = json
        const save = (saves += 1)
        // Só a última gravação fala pelo que está na tela.
        const isLast = () => save === saves && remoteUid.value === uid
        void saveRemotePreferences(uid, value).then(
          () => {
            if (isLast()) setPending(uid, {})
          },
          () => {
            // Falha de rede: vai na próxima alteração ou na próxima vez que o app abrir.
            if (isLast()) lastRemoteJson = ''
          },
        )
      }
    },
    { deep: true },
  )

  /** Ao entrar: a conta vence o dispositivo, menos no que mudou aqui e ela ainda não recebeu. */
  async function bindRemote(uid: string): Promise<void> {
    remoteUid.value = uid
    loadingRemote = true
    setPending(uid, storedPending(uid))
    try {
      const remote = await loadRemotePreferences(uid)
      if (remoteUid.value !== uid) return
      lastRemoteJson = remote ? JSON.stringify(remote) : ''
      if (Object.keys(pending).length > 0) {
        prefs.value = UserPreferencesSchema.parse({ ...(remote ?? prefs.value), ...pending })
        if (JSON.stringify(prefs.value) === lastRemoteJson) setPending(uid, {})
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
    setPending('', {})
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
