<script setup lang="ts">
import { ref } from 'vue'
import type { IntegrationProvider } from '@lifeos/contracts'
import { INTEGRATIONS, type IntegrationEntry } from '@/core/integrations/status'
import { IntegrationApiError, startIntegrationAuth } from '@/core/integrations/integrations.api'
import Button from '@/shared/ui/Button.vue'

/** Conexões por conta (ADR-047). Só aparecem quando o backend tem os segredos configurados. */
const CONNECTABLE: { provider: IntegrationProvider; label: string }[] = [
  { provider: 'spotify', label: 'Spotify' },
  { provider: 'lastfm', label: 'Last.fm' },
  { provider: 'discogs', label: 'Discogs' },
]
const connecting = ref<IntegrationProvider | null>(null)
const connectError = ref<string | null>(null)

async function connect(provider: IntegrationProvider): Promise<void> {
  connectError.value = null
  connecting.value = provider
  try {
    // Leva o usuário ao serviço para confirmar. O retorno cai em /integracoes/{provider}/callback.
    window.location.assign(await startIntegrationAuth(provider))
  } catch (error) {
    connectError.value =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível conectar agora.'
    connecting.value = null
  }
}

const STATE_LABEL: Record<IntegrationEntry['state'], string> = {
  disponivel: 'Disponível',
  'aguardando-configuracao': 'Aguardando configuração',
}
</script>

<template>
  <section
    aria-labelledby="integracoes"
    class="mt-8 space-y-4 rounded-lg border border-border bg-card p-5"
  >
    <h2 id="integracoes" class="text-base font-semibold">Integrações</h2>
    <p class="text-sm text-muted-foreground">
      Estado real nesta versão. Nada aqui está conectado a um serviço externo. O que não tem
      credencial ou implementação fica aguardando configuração.
    </p>
    <ul class="divide-y divide-border text-sm">
      <li v-for="entry in INTEGRATIONS" :key="entry.id" class="space-y-1 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-medium">{{ entry.label }}</span>
          <span
            class="rounded-sm px-2 text-xs"
            :class="
              entry.state === 'disponivel'
                ? 'bg-success/10 text-success'
                : 'bg-accent text-accent-foreground'
            "
            >{{ STATE_LABEL[entry.state] }}</span
          >
        </div>
        <p v-if="entry.requirement" class="text-xs text-muted-foreground">
          {{ entry.requirement }}
        </p>
      </li>
    </ul>
    <div class="space-y-2 border-t border-border pt-4">
      <h3 class="text-sm font-medium">Conectar conta</h3>
      <p class="text-xs text-muted-foreground">
        Você é levado ao serviço para confirmar. Nada é conectado sem a sua confirmação, e os tokens
        ficam só no servidor.
      </p>
      <div class="flex flex-wrap gap-2">
        <Button
          v-for="option in CONNECTABLE"
          :key="option.provider"
          variant="outline"
          size="sm"
          :disabled="connecting !== null"
          :aria-label="`Conectar ${option.label}`"
          @click="connect(option.provider)"
        >
          {{ connecting === option.provider ? 'Abrindo…' : `Conectar ${option.label}` }}
        </Button>
      </div>
      <p v-if="connectError" role="alert" class="text-sm text-destructive">{{ connectError }}</p>
    </div>
  </section>
</template>
