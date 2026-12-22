<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useMusicStore } from '@/core/music/music.store'
import { distinctArtists, topArtists, topTracks } from '@/core/music/music.logic'
import { IntegrationApiError, startIntegrationAuth } from '@/core/integrations/integrations.api'
import {
  SPOTIFY_STATE_LABEL,
  issueText,
  primaryAction,
  showsControls,
} from '@/core/integrations/spotify.logic'
import { useSpotifyWatch } from '@/core/music/spotify-watch'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Música (ADR-052): histórico do ListenBrainz e repertório calculado sobre as escutas carregadas. */
const music = useMusicStore()
const username = ref('')
const formError = ref<string | null>(null)
const linkError = ref<string | null>(null)
const linking = ref(false)
const LISTEN_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

useSpotifyWatch()

const artists = computed(() => topArtists(music.listens))
const tracks = computed(() => topTracks(music.listens))
const artistCount = computed(() => distinctArtists(music.listens))

function whenText(seconds: number): string {
  return LISTEN_TIME.format(new Date(seconds * 1000))
}

function isoText(value: string): string {
  return LISTEN_TIME.format(new Date(value))
}

/** Atualiza reprodução e recentes, pelo botão "Atualizar". */
function refreshSpotify(): void {
  void music.loadSpotify()
  void music.loadSpotifyRecent()
}

/** Leva à confirmação no Spotify. Leitura é o padrão; controle é pedido à parte. */
async function connectSpotify(access: 'read' | 'control'): Promise<void> {
  linkError.value = null
  linking.value = true
  try {
    window.location.assign(await startIntegrationAuth('spotify', access))
  } catch (caught) {
    linkError.value =
      caught instanceof IntegrationApiError ? caught.message : 'Não foi possível conectar agora.'
    linking.value = false
  }
}

async function connectAccount(): Promise<void> {
  formError.value = null
  const name = username.value.trim()
  if (name === '') {
    formError.value = 'Informe o usuário do ListenBrainz.'
    return
  }
  const connected = await music.connect(name)
  // Limpa só se o campo ainda tiver o valor enviado: a pessoa pode ter digitado outro enquanto salvava.
  if (connected && username.value.trim() === name) username.value = ''
}

onMounted(() => {
  void music.load()
  void music.loadSpotifyRecent()
})
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Música"
      description="Histórico de escuta do ListenBrainz. O repertório é calculado sobre as escutas carregadas."
    >
      <template #actions>
        <Button
          v-if="music.username"
          variant="outline"
          size="sm"
          :busy="music.loading"
          @click="music.load"
        >
          Atualizar
        </Button>
      </template>
    </PageHeader>

    <p v-if="music.error" role="alert" class="text-sm text-destructive">{{ music.error }}</p>
    <Skeleton
      v-if="!music.loaded && music.loading"
      label="Carregando histórico de escuta…"
      :count="1"
      block-class="h-32"
    />

    <section
      aria-labelledby="musica-spotify"
      class="space-y-4 rounded-lg border border-border bg-card p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="musica-spotify" class="text-base font-semibold">Spotify</h2>
        <Button
          v-if="music.spotify?.connected"
          variant="outline"
          size="sm"
          :busy="music.spotifyBusy"
          @click="refreshSpotify"
        >
          Atualizar
        </Button>
      </div>

      <p v-if="!music.spotify && music.spotifyError" role="alert" class="text-sm text-destructive">
        {{ music.spotifyError }}
      </p>
      <Skeleton v-else-if="!music.spotify" label="Carregando Spotify…" block-class="h-6" />

      <template v-else-if="!music.spotify.connected">
        <p class="text-sm text-muted-foreground">
          Conecte sua conta para ver o que está tocando e as últimas faixas. Você é levado ao
          Spotify para confirmar. Nenhuma senha passa pelo LifeOS, e os tokens ficam só no servidor.
        </p>
        <Button size="sm" :busy="linking" @click="connectSpotify('read')">Conectar Spotify</Button>
      </template>

      <template v-else>
        <p v-if="issueText(music.spotify.issue)" role="alert" class="text-sm text-destructive">
          {{ issueText(music.spotify.issue) }}
        </p>
        <Button
          v-if="music.spotify.issue"
          size="sm"
          :busy="linking"
          @click="connectSpotify('read')"
        >
          Reconectar Spotify
        </Button>

        <template v-else>
          <div class="flex flex-col gap-4 sm:flex-row">
            <img
              v-if="music.spotify.track?.imageUrl"
              :src="music.spotify.track.imageUrl"
              :alt="music.spotify.track.album ? `Capa de ${music.spotify.track.album}` : ''"
              width="128"
              height="128"
              loading="lazy"
              class="size-32 shrink-0 rounded-md object-cover"
            />
            <div v-else aria-hidden="true" class="size-32 shrink-0 rounded-md bg-muted" />

            <div class="min-w-0 space-y-1">
              <p class="text-xs font-medium text-muted-foreground" data-testid="spotify-estado">
                {{ SPOTIFY_STATE_LABEL[music.spotify.state] }}
              </p>
              <template v-if="music.spotify.track">
                <p class="break-words font-medium">{{ music.spotify.track.name }}</p>
                <p class="break-words text-sm">{{ music.spotify.track.artist }}</p>
                <p
                  v-if="music.spotify.track.album"
                  class="break-words text-sm text-muted-foreground"
                >
                  {{ music.spotify.track.album }}
                </p>
              </template>
              <p v-else class="text-sm text-muted-foreground">
                Nada tocando e sem histórico recente.
              </p>
              <p
                v-if="music.spotify.state === 'last' && music.spotify.playedAt"
                class="text-xs text-muted-foreground"
              >
                Ouvida em {{ isoText(music.spotify.playedAt) }}. Não é reprodução ao vivo.
              </p>
              <p class="text-xs text-muted-foreground">
                Atualizado às {{ isoText(music.spotify.fetchedAt) }}
              </p>
              <a
                v-if="music.spotify.track?.url"
                :href="music.spotify.track.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-block text-sm underline underline-offset-4"
              >
                Abrir no Spotify (nova aba)
              </a>
            </div>
          </div>

          <div
            v-if="showsControls(music.spotify)"
            class="flex flex-wrap gap-2"
            role="group"
            aria-label="Controles de reprodução"
          >
            <Button
              variant="outline"
              size="sm"
              :disabled="music.spotifyBusy"
              @click="music.controlSpotify('previous')"
            >
              Anterior
            </Button>
            <Button
              size="sm"
              :disabled="music.spotifyBusy"
              @click="music.controlSpotify(primaryAction(music.spotify.state))"
            >
              {{ primaryAction(music.spotify.state) === 'pause' ? 'Pausar' : 'Reproduzir' }}
            </Button>
            <Button
              variant="outline"
              size="sm"
              :disabled="music.spotifyBusy"
              @click="music.controlSpotify('next')"
            >
              Próxima
            </Button>
          </div>
          <div v-else-if="!music.spotify.canControl" class="space-y-1">
            <Button variant="outline" size="sm" :busy="linking" @click="connectSpotify('control')">
              Permitir controle de reprodução
            </Button>
            <p class="text-xs text-muted-foreground">
              Os botões de reproduzir e pausar só aparecem com essa permissão, pedida à parte. Exige
              Spotify Premium.
            </p>
          </div>
          <a
            v-else-if="music.spotify.state !== 'playing' && music.spotify.state !== 'paused'"
            href="https://open.spotify.com"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-block text-sm underline underline-offset-4"
          >
            Abrir o Spotify em um aparelho (nova aba)
          </a>

          <div
            v-if="music.recent?.connected && !music.recent.issue"
            class="space-y-2 border-t border-border pt-4"
          >
            <h3 class="text-sm font-medium">Recentes</h3>
            <ol v-if="music.recent.items.length" class="divide-y divide-border text-sm">
              <li v-for="item in music.recent.items" :key="item.playedAt" class="py-2">
                <span class="font-medium">{{ item.track.name }}</span>
                <span class="text-muted-foreground"> — {{ item.track.artist }}</span>
                <span class="block text-xs text-muted-foreground">
                  Ouvida em {{ isoText(item.playedAt) }}
                </span>
              </li>
            </ol>
            <p v-else class="text-sm text-muted-foreground">Nenhuma faixa recente.</p>
          </div>

          <p v-if="music.spotifyError" role="alert" class="text-sm text-destructive">
            {{ music.spotifyError }}
          </p>
        </template>
      </template>

      <p v-if="linkError" role="alert" class="text-sm text-destructive">{{ linkError }}</p>
    </section>

    <section
      v-if="music.loaded && !music.username"
      aria-labelledby="musica-conectar"
      class="space-y-3 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="musica-conectar" class="text-base font-semibold">Conectar ListenBrainz</h2>
      <p class="text-sm text-muted-foreground">
        Informe seu usuário público do ListenBrainz. Só ele é guardado: nenhuma senha ou token é
        pedido. As escutas ficam públicas por padrão no ListenBrainz, sob licença CC0.
      </p>
      <form class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="connectAccount">
        <div class="space-y-1">
          <label for="musica-usuario" class="text-sm font-medium">Usuário no ListenBrainz</label>
          <input
            id="musica-usuario"
            v-model="username"
            type="text"
            maxlength="64"
            autocomplete="off"
            :class="fieldClass"
            class="w-56"
          />
        </div>
        <Button type="submit" size="sm" :busy="music.loading">
          {{ music.loading ? 'Conectando…' : 'Conectar ListenBrainz' }}
        </Button>
      </form>
      <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
    </section>

    <template v-if="music.username">
      <section
        aria-labelledby="musica-resumo"
        class="space-y-2 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="musica-resumo" class="text-base font-semibold">Resumo</h2>
        <dl class="flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <div>
            <dt class="text-muted-foreground">Conta</dt>
            <dd class="font-medium">{{ music.username }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Escutas carregadas</dt>
            <dd class="font-medium">{{ music.listens.length }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Artistas diferentes</dt>
            <dd class="font-medium">{{ artistCount }}</dd>
          </div>
        </dl>
      </section>

      <div class="grid gap-6 md:grid-cols-2">
        <section
          aria-labelledby="musica-artistas"
          class="space-y-2 rounded-lg border border-border bg-card p-5"
        >
          <h2 id="musica-artistas" class="text-base font-semibold">Artistas mais tocados</h2>
          <ol v-if="artists.length" class="space-y-1 text-sm">
            <li v-for="item in artists" :key="item.artist" class="flex justify-between gap-2">
              <span>{{ item.artist }}</span>
              <span class="text-muted-foreground">{{ item.plays }}</span>
            </li>
          </ol>
          <p v-else class="text-sm text-muted-foreground">Nenhuma escuta carregada.</p>
        </section>

        <section
          aria-labelledby="musica-faixas"
          class="space-y-2 rounded-lg border border-border bg-card p-5"
        >
          <h2 id="musica-faixas" class="text-base font-semibold">Faixas mais tocadas</h2>
          <ol v-if="tracks.length" class="space-y-1 text-sm">
            <li
              v-for="item in tracks"
              :key="`${item.artist}-${item.track}`"
              class="flex justify-between gap-2"
            >
              <span
                >{{ item.track }}
                <span class="block text-xs text-muted-foreground">{{ item.artist }}</span></span
              >
              <span class="text-muted-foreground">{{ item.plays }}</span>
            </li>
          </ol>
          <p v-else class="text-sm text-muted-foreground">Nenhuma escuta carregada.</p>
        </section>
      </div>

      <section
        aria-labelledby="musica-historico"
        class="space-y-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="musica-historico" class="text-base font-semibold">Histórico</h2>
        <ul v-if="music.listens.length" class="divide-y divide-border text-sm">
          <li
            v-for="(listen, index) in music.listens"
            :key="`${listen.listenedAt}-${index}`"
            class="py-2"
          >
            <span class="font-medium">{{ listen.artist }}</span> — {{ listen.track }}
            <span class="block text-xs text-muted-foreground">{{
              whenText(listen.listenedAt)
            }}</span>
            <span v-if="listen.release" class="block text-xs text-muted-foreground">{{
              listen.release
            }}</span>
          </li>
        </ul>
        <p v-else-if="music.loaded" class="text-sm text-muted-foreground">Nenhuma escuta ainda.</p>
        <Button
          v-if="music.hasMore"
          variant="outline"
          size="sm"
          :busy="music.loading"
          @click="music.loadMore"
        >
          {{ music.loading ? 'Carregando…' : 'Carregar mais' }}
        </Button>
      </section>
    </template>
  </div>
</template>
