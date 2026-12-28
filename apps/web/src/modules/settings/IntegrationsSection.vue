<script setup lang="ts">
import { RouterLink } from 'vue-router'
import {
  SPOTIFY_CONTROL_SCOPE,
  SPOTIFY_READ_SCOPES,
  type IntegrationStatus,
} from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { INTEGRATIONS, type IntegrationEntry } from '@/core/integrations/status'
import {
  listenBrainzRecent,
  spotifyPlayback,
  syncGoogleCalendar,
} from '@/core/integrations/integrations.api'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import ConnectionCard from './ConnectionCard.vue'
import ListenBrainzForm from './ListenBrainzForm.vue'

const STATE_LABEL: Record<IntegrationEntry['state'], string> = {
  disponivel: 'Disponível',
  'aguardando-configuracao': 'Aguardando configuração',
}

function hasRead(status: IntegrationStatus): boolean {
  return SPOTIFY_READ_SCOPES.every((scope) => status.scopes.includes(scope))
}

function hasControl(status: IntegrationStatus): boolean {
  return status.scopes.includes(SPOTIFY_CONTROL_SCOPE)
}
</script>

<template>
  <section aria-labelledby="contas-conectadas" :class="sectionClass" class="space-y-4">
    <h2 id="contas-conectadas" :class="sectionTitleClass">Contas conectadas</h2>
    <p class="text-sm text-muted-foreground">
      Suas contas em outros serviços. Nada é conectado sem a sua confirmação, e os tokens ficam só
      no servidor. O que elas trazem aparece em
      <RouterLink to="/musica" class="underline underline-offset-4">Música</RouterLink>, Coleções e
      <RouterLink to="/calendario" class="underline underline-offset-4">Calendário</RouterLink>.
    </p>

    <ConnectionCard
      provider="spotify"
      description="Lê o que está tocando e as faixas recentes. O controle de reprodução é pedido à parte e exige Spotify Premium."
      :refresh="spotifyPlayback"
    >
      <template #details="{ status }">
        <ul class="space-y-1 text-sm">
          <li>Leitura: {{ hasRead(status) ? 'concedida' : 'pendente' }}</li>
          <li>Controle de reprodução: {{ hasControl(status) ? 'concedido' : 'não concedido' }}</li>
        </ul>
      </template>
      <template #actions="{ status, busy, authorize }">
        <Button
          v-if="!hasControl(status)"
          variant="outline"
          size="sm"
          :disabled="busy"
          @click="authorize('control')"
        >
          Permitir controle de reprodução
        </Button>
      </template>
      <template #note>
        <p class="text-xs text-muted-foreground">
          Para revogar também no Spotify, remova o LifeOS nas configurações de aplicativos da sua
          conta. A API do Spotify não permite revogar daqui.
        </p>
      </template>
    </ConnectionCard>

    <ConnectionCard
      provider="listenbrainz"
      description="Lê o seu histórico de escuta. Só o nome de usuário público é guardado; as escutas ficam públicas no ListenBrainz por padrão, sob licença CC0."
      :refresh="() => listenBrainzRecent({ count: 1 })"
    >
      <template #form="{ connected }"><ListenBrainzForm @connected="connected" /></template>
    </ConnectionCard>

    <ConnectionCard
      provider="discogs"
      description="Busca dados de discos pelo código de barras, em Coleções. Nada é lido da sua coleção no Discogs nem gravado lá."
    />

    <ConnectionCard
      v-if="env.googleCalendar"
      provider="google-calendar"
      description="Mostra no Calendário os eventos da sua agenda principal, só para você. Copia título e horário de um mês atrás até seis meses à frente, e nunca altera nada no Google."
      :refresh="syncGoogleCalendar"
    >
      <template #note>
        <p class="text-xs text-muted-foreground">
          Desconectar apaga os eventos copiados e retira a permissão no Google.
        </p>
      </template>
    </ConnectionCard>
  </section>

  <section aria-labelledby="integracoes" :class="sectionClass" class="space-y-4">
    <h2 id="integracoes" :class="sectionTitleClass">Serviços disponíveis</h2>
    <p class="text-sm text-muted-foreground">
      O que esta versão do LifeOS oferece. Disponível não quer dizer conectado: suas contas ficam em
      “Contas conectadas”.
    </p>
    <ul :class="ruledListClass" class="text-sm">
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
  </section>
</template>
