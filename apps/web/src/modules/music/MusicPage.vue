<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { History, ListMusic, Pause, Play, RefreshCw, SkipBack, SkipForward } from 'lucide-vue-next'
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
import SongsSection from './SongsSection.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import CoverImage from '@/shared/ui/CoverImage.vue'
import SpotifyIcon from '@/shared/ui/SpotifyIcon.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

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
  <div class="space-y-10">
    <PageHeader
      title="Música"
      description="Suas músicas com cifra e letra, o que toca no Spotify e o histórico do ListenBrainz."
    />

    <p v-if="music.error" role="alert" class="text-sm text-destructive">{{ music.error }}</p>
    <Skeleton
      v-if="!music.loaded && music.loading"
      label="Carregando histórico de escuta…"
      :count="1"
      block-class="h-32"
    />

    <section aria-labelledby="musica-spotify" :class="sectionClass" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="musica-spotify" :class="sectionTitleClass"><SpotifyIcon />Spotify</h2>
        <Button
          v-if="music.spotify?.connected"
          variant="outline"
          size="sm"
          :busy="music.spotifyBusy"
          @click="refreshSpotify"
        >
          <RefreshCw class="size-4" aria-hidden="true" />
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
          <div class="flex flex-col gap-5 sm:flex-row sm:gap-8">
            <CoverImage
              v-if="music.spotify.track"
              :src="music.spotify.track.imageUrl"
              :label="`Capa de ${music.spotify.track.album ?? music.spotify.track.name}`"
              missing-label="Sem capa"
              class="size-48 md:size-56"
            />

            <div class="min-w-0 flex-1 space-y-2">
              <p class="text-sm text-muted-foreground" data-testid="spotify-estado">
                {{ SPOTIFY_STATE_LABEL[music.spotify.state] }}
              </p>
              <template v-if="music.spotify.track">
                <p class="font-display text-3xl font-bold tracking-tight text-balance break-words">
                  {{ music.spotify.track.name }}
                </p>
                <div class="flex items-center gap-3 py-1 text-sm">
                  <CoverImage
                    :src="music.spotify.track.mainArtist?.imageUrl ?? null"
                    :label="`Foto de ${music.spotify.track.mainArtist?.name}`"
                    missing-label="Sem foto do artista"
                    class="size-12"
                  />
                  <span class="min-w-0">
                    <span class="block text-base font-medium break-words">{{
                      music.spotify.track.artist
                    }}</span>
                    <a
                      v-if="music.spotify.track.mainArtist"
                      :href="music.spotify.track.mainArtist.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-xs underline underline-offset-4"
                    >
                      Ver {{ music.spotify.track.mainArtist.name }} no Spotify (nova aba)
                    </a>
                  </span>
                </div>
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
              <SkipBack class="size-4" aria-hidden="true" />
              Anterior
            </Button>
            <Button
              size="sm"
              :disabled="music.spotifyBusy"
              @click="music.controlSpotify(primaryAction(music.spotify.state))"
            >
              <Pause
                v-if="primaryAction(music.spotify.state) === 'pause'"
                class="size-4"
                aria-hidden="true"
              />
              <Play v-else class="size-4" aria-hidden="true" />
              {{ primaryAction(music.spotify.state) === 'pause' ? 'Pausar' : 'Reproduzir' }}
            </Button>
            <Button
              variant="outline"
              size="sm"
              :disabled="music.spotifyBusy"
              @click="music.controlSpotify('next')"
            >
              <SkipForward class="size-4" aria-hidden="true" />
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

          <div v-if="music.recent?.connected && !music.recent.issue" class="space-y-2 pt-4">
            <h3 class="font-display text-base font-semibold">Recentes</h3>
            <ol
              v-if="music.recent.items.length"
              class="divide-y divide-border border-y border-border text-sm"
            >
              <li
                v-for="item in music.recent.items"
                :key="item.playedAt"
                class="flex items-center gap-3 py-2"
              >
                <CoverImage
                  :src="item.track.imageUrl"
                  :label="`Capa de ${item.track.album ?? item.track.name}`"
                  missing-label="Sem capa"
                  class="size-12"
                />
                <div class="min-w-0 break-words">
                  <a
                    v-if="item.track.url"
                    :href="item.track.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="font-medium underline underline-offset-4"
                    >{{ item.track.name
                    }}<span class="sr-only"> (abre no Spotify, em nova aba)</span></a
                  >
                  <span v-else class="font-medium">{{ item.track.name }}</span>
                  <span class="block text-muted-foreground">{{ item.track.artist }}</span>
                  <span class="block text-xs text-muted-foreground">
                    Ouvida em {{ isoText(item.playedAt) }}
                  </span>
                </div>
              </li>
            </ol>
            <p v-else class="text-sm text-muted-foreground">Nenhuma faixa recente.</p>
          </div>
          <p class="text-xs text-muted-foreground">Dados, capas e fotos: Spotify.</p>

          <p v-if="music.spotifyError" role="alert" class="text-sm text-destructive">
            {{ music.spotifyError }}
          </p>
        </template>
      </template>

      <p v-if="linkError" role="alert" class="text-sm text-destructive">{{ linkError }}</p>
    </section>

    <SongsSection :track="music.spotify?.track ?? null" />

    <section
      v-if="music.loaded && !music.username"
      aria-labelledby="musica-conectar"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="musica-conectar" :class="sectionTitleClass">Conectar ListenBrainz</h2>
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
      <section aria-labelledby="musica-resumo" :class="sectionClass" class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="musica-resumo" :class="sectionTitleClass">Resumo</h2>
          <Button variant="outline" size="sm" :busy="music.loading" @click="music.load">
            <RefreshCw class="size-4" aria-hidden="true" />
            Atualizar
          </Button>
        </div>
        <dl class="flex flex-wrap items-start gap-x-10 gap-y-3 text-sm">
          <div>
            <dt class="text-muted-foreground">Conta</dt>
            <dd class="font-medium">{{ music.username }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Escutas carregadas</dt>
            <dd class="font-display text-3xl font-bold tracking-tight tabular-nums">
              {{ music.listens.length }}
            </dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Artistas diferentes</dt>
            <dd class="font-display text-3xl font-bold tracking-tight tabular-nums">
              {{ artistCount }}
            </dd>
          </div>
        </dl>
        <p class="text-xs text-muted-foreground">
          Resumo, rankings e histórico: ListenBrainz. Capas: Cover Art Archive. Os números contam só
          as escutas carregadas.
        </p>
      </section>

      <div class="grid gap-x-6 gap-y-10 md:grid-cols-2">
        <section aria-labelledby="musica-artistas" :class="sectionClass" class="space-y-2">
          <h2 id="musica-artistas" :class="sectionTitleClass">
            <ListMusic aria-hidden="true" />Artistas mais tocados
          </h2>
          <ol v-if="artists.length" class="divide-y divide-border text-sm">
            <li
              v-for="item in artists"
              :key="item.artist"
              class="flex justify-between gap-2 py-2.5"
            >
              <span>{{ item.artist }}</span>
              <span class="font-medium tabular-nums">{{ item.plays }}</span>
            </li>
          </ol>
          <p v-else class="text-sm text-muted-foreground">Nenhuma escuta carregada.</p>
        </section>

        <section aria-labelledby="musica-faixas" :class="sectionClass" class="space-y-2">
          <h2 id="musica-faixas" :class="sectionTitleClass">
            <ListMusic aria-hidden="true" />Faixas mais tocadas
          </h2>
          <ol v-if="tracks.length" class="divide-y divide-border text-sm">
            <li
              v-for="item in tracks"
              :key="`${item.artist}-${item.track}`"
              class="flex items-center gap-3 py-2"
            >
              <CoverImage
                :src="item.coverUrl"
                :label="`Capa do disco de ${item.track}`"
                missing-label="Sem capa"
                class="size-10"
              />
              <span class="min-w-0 flex-1 break-words"
                >{{ item.track }}
                <span class="block text-xs text-muted-foreground">{{ item.artist }}</span></span
              >
              <span class="font-medium tabular-nums">{{ item.plays }}</span>
            </li>
          </ol>
          <p v-else class="text-sm text-muted-foreground">Nenhuma escuta carregada.</p>
        </section>
      </div>

      <section aria-labelledby="musica-historico" :class="sectionClass" class="space-y-3">
        <h2 id="musica-historico" :class="sectionTitleClass">
          <History aria-hidden="true" />Histórico
        </h2>
        <ul v-if="music.listens.length" class="divide-y divide-border text-sm">
          <li
            v-for="(listen, index) in music.listens"
            :key="`${listen.listenedAt}-${index}`"
            class="flex items-center gap-3 py-2"
          >
            <CoverImage
              :src="listen.coverUrl"
              :label="`Capa de ${listen.release ?? listen.track}`"
              missing-label="Sem capa"
              class="size-12"
            />
            <div class="min-w-0 break-words">
              <span class="font-medium">{{ listen.track }}</span>
              <span class="block text-muted-foreground">{{ listen.artist }}</span>
              <span class="block text-xs text-muted-foreground">{{
                whenText(listen.listenedAt)
              }}</span>
              <span v-if="listen.release" class="block text-xs text-muted-foreground">{{
                listen.release
              }}</span>
            </div>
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
