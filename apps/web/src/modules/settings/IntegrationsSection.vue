<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  SPOTIFY_CONTROL_SCOPE,
  SPOTIFY_READ_SCOPES,
  type IntegrationProvider,
  type IntegrationStatus,
  type ListenBrainzRecent,
} from '@lifeos/contracts'
import { INTEGRATIONS, type IntegrationEntry } from '@/core/integrations/status'
import {
  IntegrationApiError,
  connectListenBrainz,
  disconnectIntegration,
  listenBrainzRecent,
  readIntegrationStatus,
  startIntegrationAuth,
} from '@/core/integrations/integrations.api'
import { issueText } from '@/core/integrations/spotify.logic'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Conexões por conta (ADR-047). Só aparecem quando o backend tem os segredos configurados. */
const CONNECTABLE: { provider: IntegrationProvider; label: string }[] = [
  { provider: 'discogs', label: 'Discogs' },
]
const connecting = ref<IntegrationProvider | null>(null)
const connectError = ref<string | null>(null)

async function connect(
  provider: IntegrationProvider,
  access: 'read' | 'control' = 'read',
): Promise<void> {
  connectError.value = null
  connecting.value = provider
  try {
    // Leva o usuário ao serviço para confirmar. O retorno cai em /integracoes/{provider}/callback.
    window.location.assign(await startIntegrationAuth(provider, access))
  } catch (error) {
    connectError.value =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível conectar agora.'
    connecting.value = null
  }
}

/** ListenBrainz (ADR-050): só o nome de usuário público; nenhum token. */
/** Spotify (seção 3): status vem do Firestore, sem chamar o serviço. Desconectar pede confirmação. */
const spotifyStatus = ref<IntegrationStatus | null>(null)
const spotifyLoaded = ref(false)
const spotifyError = ref<string | null>(null)
/** Provedor cuja desconexão aguarda confirmação. */
const confirming = ref<'spotify' | 'listenbrainz' | null>(null)

async function loadSpotifyStatus(): Promise<void> {
  spotifyError.value = null
  try {
    spotifyStatus.value = await readIntegrationStatus('spotify')
  } catch {
    spotifyError.value = 'Não foi possível ler o estado do Spotify agora.'
  } finally {
    spotifyLoaded.value = true
  }
}

const spotifyScopes = () => spotifyStatus.value?.scopes ?? []
const hasRead = () => SPOTIFY_READ_SCOPES.every((scope) => spotifyScopes().includes(scope))
const hasControl = () => spotifyScopes().includes(SPOTIFY_CONTROL_SCOPE)

async function disconnect(provider: 'spotify' | 'listenbrainz'): Promise<void> {
  confirming.value = null
  try {
    await disconnectIntegration({ provider })
    if (provider === 'spotify') await loadSpotifyStatus()
    else await loadListenBrainz()
  } catch (error) {
    const message =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível desconectar agora.'
    if (provider === 'spotify') spotifyError.value = message
    else listenbrainzError.value = message
  }
}

const listenbrainz = ref<ListenBrainzRecent | null>(null)
const listenbrainzUser = ref('')
const listenbrainzBusy = ref(false)
const listenbrainzError = ref<string | null>(null)
const LISTEN_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function whenText(seconds: number): string {
  return LISTEN_TIME.format(new Date(seconds * 1000))
}

async function loadListenBrainz(): Promise<void> {
  listenbrainzError.value = null
  try {
    listenbrainz.value = await listenBrainzRecent()
  } catch (error) {
    listenbrainzError.value =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível carregar agora.'
  }
}

async function connectListenBrainzAccount(): Promise<void> {
  listenbrainzError.value = null
  const username = listenbrainzUser.value.trim()
  if (username === '') {
    listenbrainzError.value = 'Informe o usuário do ListenBrainz.'
    return
  }
  listenbrainzBusy.value = true
  try {
    await connectListenBrainz({ username })
    // Limpa só se o campo ainda tiver o valor enviado: a pessoa pode ter digitado outro enquanto salvava.
    if (listenbrainzUser.value.trim() === username) listenbrainzUser.value = ''
    await loadListenBrainz()
  } catch (error) {
    listenbrainzError.value =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível conectar agora.'
  } finally {
    listenbrainzBusy.value = false
  }
}

onMounted(() => {
  void loadListenBrainz()
  void loadSpotifyStatus()
})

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
    <section aria-labelledby="spotify-titulo" class="space-y-3 border-t border-border pt-4">
      <h3 id="spotify-titulo" class="text-sm font-medium">Spotify</h3>
      <p class="text-xs text-muted-foreground">
        Leitura do que está tocando e das faixas recentes. O controle de reprodução é pedido à parte
        e exige Spotify Premium. Os tokens ficam só no servidor.
      </p>

      <template v-if="spotifyStatus">
        <p class="text-sm">
          Conectado desde
          {{ new Date(spotifyStatus.connectedAt).toLocaleDateString('pt-BR') }}
        </p>
        <ul class="space-y-1 text-sm">
          <li>Leitura: {{ hasRead() ? 'concedida' : 'pendente' }}</li>
          <li>Controle de reprodução: {{ hasControl() ? 'concedido' : 'não concedido' }}</li>
        </ul>
        <p v-if="issueText(spotifyStatus.issue)" role="alert" class="text-sm text-destructive">
          {{ issueText(spotifyStatus.issue) }}
        </p>
        <div class="flex flex-wrap gap-2">
          <Button
            v-if="spotifyStatus.issue || !hasRead()"
            size="sm"
            :disabled="connecting !== null"
            @click="connect('spotify', 'read')"
          >
            Reconectar Spotify
          </Button>
          <Button
            v-if="!hasControl()"
            variant="outline"
            size="sm"
            :disabled="connecting !== null"
            @click="connect('spotify', 'control')"
          >
            Permitir controle de reprodução
          </Button>
          <Button
            v-if="confirming !== 'spotify'"
            variant="outline"
            size="sm"
            @click="confirming = 'spotify'"
          >
            Desconectar Spotify
          </Button>
          <template v-else>
            <Button variant="destructive" size="sm" @click="disconnect('spotify')">
              Confirmar desconexão
            </Button>
            <Button variant="outline" size="sm" @click="confirming = null">Cancelar</Button>
          </template>
        </div>
        <p class="text-xs text-muted-foreground">
          Para revogar também no Spotify, remova o LifeOS nas configurações de aplicativos da sua
          conta. A API do Spotify não permite revogar daqui.
        </p>
      </template>
      <div v-else-if="spotifyLoaded">
        <Button size="sm" :disabled="connecting !== null" @click="connect('spotify')">
          Conectar Spotify
        </Button>
      </div>
      <p v-if="spotifyError" role="alert" class="text-sm text-destructive">{{ spotifyError }}</p>
    </section>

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

    <section aria-labelledby="listenbrainz-titulo" class="space-y-3 border-t border-border pt-4">
      <h3 id="listenbrainz-titulo" class="text-sm font-medium">
        Histórico de escuta (ListenBrainz)
      </h3>
      <p class="text-xs text-muted-foreground">
        Só o nome de usuário público é guardado. As escutas são lidas do ListenBrainz, onde ficam
        públicas por padrão, sob licença CC0.
      </p>

      <template v-if="listenbrainz?.username">
        <p class="text-sm">
          Conectado como <span class="font-medium">{{ listenbrainz.username }}</span>
        </p>
        <ul v-if="listenbrainz.listens.length" class="divide-y divide-border text-sm">
          <li
            v-for="(listen, index) in listenbrainz.listens"
            :key="`${listen.listenedAt}-${index}`"
            class="py-2"
          >
            <span class="font-medium">{{ listen.artist }}</span> — {{ listen.track }}
            <span class="block text-xs text-muted-foreground"
              >{{ whenText(listen.listenedAt)
              }}<template v-if="listen.release"> · {{ listen.release }}</template></span
            >
          </li>
        </ul>
        <p v-else class="text-sm text-muted-foreground">Nenhuma escuta recente.</p>
        <div class="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            :disabled="listenbrainzBusy"
            @click="loadListenBrainz"
          >
            Atualizar
          </Button>
          <Button
            v-if="confirming !== 'listenbrainz'"
            variant="outline"
            size="sm"
            @click="confirming = 'listenbrainz'"
          >
            Desconectar ListenBrainz
          </Button>
          <template v-else>
            <Button variant="destructive" size="sm" @click="disconnect('listenbrainz')">
              Confirmar desconexão
            </Button>
            <Button variant="outline" size="sm" @click="confirming = null">Cancelar</Button>
          </template>
        </div>
      </template>

      <form
        v-else
        class="flex flex-wrap items-end gap-2"
        novalidate
        @submit.prevent="connectListenBrainzAccount"
      >
        <div class="space-y-1">
          <label for="listenbrainz-usuario" class="text-sm font-medium"
            >Usuário no ListenBrainz</label
          >
          <input
            id="listenbrainz-usuario"
            v-model="listenbrainzUser"
            type="text"
            maxlength="64"
            autocomplete="off"
            :class="fieldClass"
            class="w-56"
          />
        </div>
        <Button type="submit" size="sm" :disabled="listenbrainzBusy">
          {{ listenbrainzBusy ? 'Conectando…' : 'Conectar ListenBrainz' }}
        </Button>
      </form>
      <p v-if="listenbrainzError" role="alert" class="text-sm text-destructive">
        {{ listenbrainzError }}
      </p>
    </section>
  </section>
</template>
