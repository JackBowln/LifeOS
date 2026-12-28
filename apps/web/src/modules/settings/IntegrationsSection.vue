<script setup lang="ts">
import { RouterLink } from 'vue-router'
import {
  GMAIL_DRAFT_SCOPE,
  SPOTIFY_CONTROL_SCOPE,
  SPOTIFY_READ_SCOPES,
  type IntegrationStatus,
} from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { CONNECTION_LABEL } from '@/core/integrations/connection.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { INTEGRATIONS, type IntegrationEntry } from '@/core/integrations/status'
import {
  githubOverview,
  gmailMessages,
  listenBrainzRecent,
  spotifyPlayback,
  syncGoogleCalendar,
  syncICloudCalendar,
} from '@/core/integrations/integrations.api'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import ConnectionCard from './ConnectionCard.vue'
import ICloudForm from './ICloudForm.vue'
import ListenBrainzForm from './ListenBrainzForm.vue'

const STATE_LABEL: Record<IntegrationEntry['state'], string> = {
  disponivel: 'Disponível',
  'aguardando-configuracao': 'Aguardando configuração',
}

/** O Google retira as permissões do projeto todas de uma vez (ADR-147). */
const GOOGLE_NOTE =
  'Desconectar apaga o acesso guardado aqui. Com Gmail e Google Calendar conectados, a permissão só sai da sua conta Google quando você desconectar os dois.'

const preferences = usePreferencesStore()
const refreshGmail = () => gmailMessages({ query: '', pageToken: null })
const refreshICloud = () => syncICloudCalendar(preferences.prefs.timeZone || env.defaultTimeZone)

/** Serviço ligado que já tem cartão acima não se repete aqui. */
const services = INTEGRATIONS.filter(
  (entry) => entry.state !== 'disponivel' || !(entry.id in CONNECTION_LABEL),
)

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
      Nada é conectado sem a sua confirmação, e os tokens ficam só no servidor. O que as contas
      trazem aparece em
      <template v-if="env.github"
        ><RouterLink to="/github" class="underline underline-offset-4">GitHub</RouterLink
        >, </template
      ><template v-if="env.gmail"
        ><RouterLink to="/emails" class="underline underline-offset-4">E-mails</RouterLink
        >, </template
      ><RouterLink to="/musica" class="underline underline-offset-4">Música</RouterLink>, Coleções e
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
      description="Copia título e horário da sua agenda principal para o Calendário, só para você. Nada muda no Google, e desconectar apaga a cópia."
      :refresh="syncGoogleCalendar"
    >
      <template v-if="env.gmail" #note>
        <p class="text-xs text-muted-foreground">{{ GOOGLE_NOTE }}</p>
      </template>
    </ConnectionCard>

    <ConnectionCard
      v-if="env.icloudCalendar"
      provider="icloud"
      description="Copia título e horário dos seus calendários do iCloud, só para você. Nada muda lá, e desconectar apaga a cópia e a senha."
      :refresh="refreshICloud"
    >
      <template #form="{ connected, changing }">
        <ICloudForm :open="changing" @connected="connected" />
      </template>
      <template #note>
        <p class="text-xs text-muted-foreground">
          Para encerrar o acesso também na Apple, revogue a senha de app em account.apple.com.
        </p>
      </template>
    </ConnectionCard>

    <ConnectionCard
      v-if="env.github"
      provider="github"
      description="Lê issues e PRs abertos dos repositórios que você escolher. O GitHub só oferece esse acesso junto com o de escrita; o LifeOS nunca escreve lá."
      :refresh="githubOverview"
    >
      <template #note>
        <p class="text-xs text-muted-foreground">
          Desconectar também retira o acesso no GitHub. Para conferir, veja Authorized OAuth Apps
          nas configurações da sua conta lá.
        </p>
      </template>
    </ConnectionCard>

    <ConnectionCard
      v-if="env.gmail"
      provider="gmail"
      description="Lê os e-mails na hora, sem guardar nenhum, e cria rascunhos. A permissão do Google para rascunhos também permite enviar; o LifeOS nunca envia."
      :refresh="refreshGmail"
    >
      <template #details="{ status }">
        <p class="text-sm">
          Rascunhos:
          {{
            status.scopes.includes(GMAIL_DRAFT_SCOPE) ? 'permitidos' : 'não permitidos no Google'
          }}
        </p>
      </template>
      <template v-if="env.googleCalendar" #note>
        <p class="text-xs text-muted-foreground">{{ GOOGLE_NOTE }}</p>
      </template>
    </ConnectionCard>
  </section>

  <section aria-labelledby="integracoes" :class="sectionClass" class="space-y-4">
    <h2 id="integracoes" :class="sectionTitleClass">Serviços disponíveis</h2>
    <p class="text-sm text-muted-foreground">
      Funcionam sem conta, ou ainda dependem de configuração.
    </p>
    <ul :class="ruledListClass" class="text-sm">
      <li v-for="entry in services" :key="entry.id" class="space-y-1 py-2">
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
