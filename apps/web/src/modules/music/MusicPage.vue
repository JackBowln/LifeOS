<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { History, Link2, ListMusic, RefreshCw } from 'lucide-vue-next'
import { useMusicStore } from '@/core/music/music.store'
import { distinctArtists, topArtists, topTracks } from '@/core/music/music.logic'
import { IntegrationApiError, startIntegrationAuth } from '@/core/integrations/integrations.api'
import { useSpotifyWatch } from '@/core/music/spotify-watch'
import FavoriteSongs from './FavoriteSongs.vue'
import NowPlaying from './NowPlaying.vue'
import RecentTracks from './RecentTracks.vue'
import SongsSection from './SongsSection.vue'
import { formatListenTime } from './listen-time'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import CoverImage from '@/shared/ui/CoverImage.vue'
import SpotifyIcon from '@/shared/ui/SpotifyIcon.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass, subsectionClass } from '@/shared/ui/section.variants'

/** Música (ADR-052): histórico do ListenBrainz e repertório calculado sobre as escutas carregadas. */
const music = useMusicStore()
const username = ref('')
const formError = ref<string | null>(null)
const linkError = ref<string | null>(null)
const linking = ref(false)

useSpotifyWatch()

const artists = computed(() => topArtists(music.listens))
const tracks = computed(() => topTracks(music.listens))
const artistCount = computed(() => distinctArtists(music.listens))

const recentItems = computed(() =>
  music.recent?.connected && !music.recent.issue ? music.recent.items : [],
)
const spotifyTracks = computed(() => [
  ...(music.spotify?.track ? [music.spotify.track] : []),
  ...recentItems.value.map((item) => item.track),
])
const needsSpotify = computed(() => music.spotify?.connected === false)
const needsListenBrainz = computed(() => music.loaded && !music.username)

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
      description="Suas músicas com cifra e letra, o que toca no Spotify e o histórico do ListenBrainz."
    />

    <p v-if="music.error" role="alert" class="text-sm text-destructive">{{ music.error }}</p>
    <Skeleton
      v-if="!music.loaded && music.loading"
      label="Carregando histórico de escuta…"
      :count="1"
      block-class="h-32"
    />

    <p v-if="!music.spotify && music.spotifyError" role="alert" class="text-sm text-destructive">
      {{ music.spotifyError }}
    </p>
    <Skeleton v-else-if="!music.spotify" label="Carregando Spotify…" block-class="h-6" />
    <template v-else-if="music.spotify.connected">
      <NowPlaying :playback="music.spotify" :linking="linking" @connect="connectSpotify" />
      <p v-if="linkError" role="alert" class="text-sm text-destructive">{{ linkError }}</p>
      <RecentTracks v-if="recentItems.length" :items="recentItems" />
      <FavoriteSongs :tracks="spotifyTracks" />
    </template>

    <!-- Fica sempre no mesmo lugar: a chegada do Spotify não fecha a folha de música nova. -->
    <SongsSection :track="music.spotify?.track ?? null" />
    <FavoriteSongs v-if="!music.spotify?.connected" :tracks="[]" />

    <section
      v-if="needsSpotify || needsListenBrainz"
      aria-labelledby="musica-contas"
      :class="sectionClass"
      class="space-y-4"
    >
      <h2 id="musica-contas" :class="sectionTitleClass">
        <Link2 aria-hidden="true" />Conectar contas
      </h2>
      <div v-if="needsSpotify" class="space-y-3">
        <h3 class="flex items-center gap-2 font-semibold"><SpotifyIcon />Spotify</h3>
        <p class="text-sm text-muted-foreground">
          Conecte sua conta para ver o que está tocando e as últimas faixas. Você é levado ao
          Spotify para confirmar. Nenhuma senha passa pelo LifeOS, e os tokens ficam só no servidor.
        </p>
        <Button size="sm" :busy="linking" @click="connectSpotify('read')">Conectar Spotify</Button>
        <p v-if="linkError" role="alert" class="text-sm text-destructive">{{ linkError }}</p>
      </div>
      <div v-if="needsListenBrainz" class="space-y-3" :class="needsSpotify ? subsectionClass : ''">
        <h3 class="font-semibold">Conectar ListenBrainz</h3>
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
      </div>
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
            <dd class="text-3xl font-bold tracking-tight tabular-nums">
              {{ music.listens.length }}
            </dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Artistas diferentes</dt>
            <dd class="text-3xl font-bold tracking-tight tabular-nums">
              {{ artistCount }}
            </dd>
          </div>
        </dl>
        <p class="text-xs text-muted-foreground">
          Resumo, rankings e histórico: ListenBrainz. Capas: Cover Art Archive. Os números contam só
          as escutas carregadas.
        </p>
      </section>

      <div class="grid items-start gap-6 md:grid-cols-2">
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
                formatListenTime(listen.listenedAt * 1000)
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
