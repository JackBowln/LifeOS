import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { GitHubOverview } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { IntegrationApiError, githubOverview } from '@/core/integrations/integrations.api'

/** A página e o cartão do Hoje dividem a leitura por este tempo; Atualizar lê na hora. */
const FRESH_MS = 5 * 60_000

/** Issues e PRs do GitHub (ADR-146). Ficam só na memória, até a pessoa sair ou trocar a conta. */
export const useGitHubStore = defineStore('github', () => {
  const overview = ref<GitHubOverview | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const readAt = ref<string | null>(null)

  /** Muda a cada leitura e troca de conta: só a resposta do último pedido vale. */
  let session = 0

  async function load(): Promise<void> {
    const asked = ++session
    loading.value = true
    error.value = null
    try {
      const data = await githubOverview()
      if (asked !== session) return
      overview.value = data
      readAt.value = new Date().toISOString()
    } catch (caught) {
      if (asked !== session) return
      error.value =
        caught instanceof IntegrationApiError
          ? caught.message
          : 'Não foi possível carregar agora. Tente novamente.'
    } finally {
      if (asked === session) loading.value = false
    }
  }

  /** Ao abrir uma tela: não repete uma leitura recente nem uma em andamento. */
  async function open(): Promise<void> {
    const recent = readAt.value && Date.now() - Date.parse(readAt.value) < FRESH_MS
    if (!loading.value && !recent) await load()
  }

  function reset(): void {
    session += 1
    overview.value = null
    loading.value = false
    error.value = null
    readAt.value = null
  }

  watch(() => useAuthStore().user?.uid, reset, { flush: 'sync' })

  return { overview, loading, error, readAt, load, open, reset }
})
