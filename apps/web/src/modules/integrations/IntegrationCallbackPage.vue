<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { IntegrationProvider } from '@lifeos/contracts'
import { callbackInput, isIntegrationProvider } from '@/core/integrations/callback'
import { IntegrationApiError, completeIntegrationAuth } from '@/core/integrations/integrations.api'
import PageHeader from '@/shared/ui/PageHeader.vue'

/**
 * Rota de retorno das conexões (ADR-047). Recebe os parâmetros do serviço, pede ao backend que
 * conclua a troca e mostra o resultado. Os tokens nunca chegam aqui.
 */
const LABEL: Record<IntegrationProvider, string> = {
  spotify: 'Spotify',
  lastfm: 'Last.fm',
  discogs: 'Discogs',
}

const route = useRoute()
const provider = computed(() => String(route.params['provider'] ?? ''))
const phase = ref<'working' | 'done' | 'failed'>('working')
const message = ref('Confirmando a conexão…')

function queryOf(): Record<string, string | undefined> {
  const entries = Object.entries(route.query).map(([key, value]) => [
    key,
    Array.isArray(value) ? value[0] : (value ?? undefined),
  ])
  return Object.fromEntries(entries)
}

onMounted(async () => {
  if (!isIntegrationProvider(provider.value)) {
    phase.value = 'failed'
    message.value = 'Serviço desconhecido.'
    return
  }
  const parsed = callbackInput(provider.value, queryOf())
  if (!parsed.ok) {
    phase.value = 'failed'
    message.value = parsed.message
    return
  }
  try {
    const status = await completeIntegrationAuth(parsed.input)
    phase.value = 'done'
    message.value = status.account
      ? `${LABEL[provider.value]} conectado, conta ${status.account}.`
      : `${LABEL[provider.value]} conectado.`
  } catch (error) {
    phase.value = 'failed'
    message.value =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível concluir agora.'
  }
})
</script>

<template>
  <div class="space-y-6">
    <PageHeader title="Conexão" description="Confirmação da conexão com um serviço externo." />
    <p
      :role="phase === 'failed' ? 'alert' : 'status'"
      class="text-sm"
      :class="phase === 'failed' ? 'text-destructive' : 'text-foreground'"
    >
      {{ message }}
    </p>
    <RouterLink to="/configuracoes" class="text-sm underline underline-offset-4">
      Voltar para Configurações
    </RouterLink>
  </div>
</template>
