import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { GmailListItem } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { IntegrationApiError, gmailMessages } from '@/core/integrations/integrations.api'

/** A página e a Caixa de entrada dividem a leitura por este tempo; Atualizar lê na hora. */
const FRESH_MS = 5 * 60_000

/** Lista de e-mails (ADR-147). Fica só na memória, até a pessoa sair ou trocar a conta. */
export const useGmailStore = defineStore('gmail', () => {
  const connected = ref<boolean | null>(null)
  const canDraft = ref(false)
  const messages = ref<GmailListItem[]>([])
  const nextPageToken = ref<string | null>(null)
  /** Busca da lista atual. Vazia, é a caixa de entrada do Gmail. */
  const query = ref('')
  const loading = ref(false)
  const error = ref<string | null>(null)
  const readAt = ref<string | null>(null)

  /** Muda a cada leitura e troca de conta: só a resposta do último pedido vale. */
  let session = 0

  async function read(pageToken: string | null): Promise<void> {
    const asked = ++session
    loading.value = true
    error.value = null
    try {
      const data = await gmailMessages({ query: query.value, pageToken })
      if (asked !== session) return
      connected.value = data.connected
      canDraft.value = data.canDraft
      messages.value = pageToken ? [...messages.value, ...data.messages] : data.messages
      nextPageToken.value = data.nextPageToken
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

  async function load(search = query.value): Promise<void> {
    if (search !== query.value) {
      query.value = search
      messages.value = []
      nextPageToken.value = null
      readAt.value = null
    }
    await read(null)
  }

  async function more(): Promise<void> {
    if (nextPageToken.value && !loading.value) await read(nextPageToken.value)
  }

  /** Ao abrir uma tela: não repete uma leitura recente nem uma em andamento. */
  async function open(search = query.value): Promise<void> {
    const same = search === query.value
    const recent = readAt.value && Date.now() - Date.parse(readAt.value) < FRESH_MS
    if (!same || (!loading.value && !recent)) await load(search)
  }

  function reset(): void {
    session += 1
    connected.value = null
    canDraft.value = false
    messages.value = []
    nextPageToken.value = null
    query.value = ''
    loading.value = false
    error.value = null
    readAt.value = null
  }

  watch(() => useAuthStore().user?.uid, reset, { flush: 'sync' })

  return {
    connected,
    canDraft,
    messages,
    nextPageToken,
    query,
    loading,
    error,
    readAt,
    load,
    more,
    open,
    reset,
  }
})
