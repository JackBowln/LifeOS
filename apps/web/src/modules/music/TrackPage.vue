<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Guitar, MicVocal } from 'lucide-vue-next'
import { spotifyTrackIdFrom } from '@/core/music/chart.logic'
import { useMusicStore } from '@/core/music/music.store'
import { useSongsData, useSongsStore } from '@/core/music/songs.store'
import { useSpotifyWatch } from '@/core/music/spotify-watch'
import { searchTerms, trackFromState } from '@/core/music/track'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import PasteChart from './PasteChart.vue'
import SongLyrics from './SongLyrics.vue'
import SpotifyPlayButton from './SpotifyPlayButton.vue'
import SpotifyTrackInfo from './SpotifyTrackInfo.vue'
import TrackChords from './TrackChords.vue'

/** Tocar uma faixa do Spotify sem salvá-la (ADR-155). Só colar uma cifra grava alguma coisa. */
useSongsData()
useSpotifyWatch(() => !!stored || !searching.value)
const store = useSongsStore()
const music = useMusicStore()
const route = useRoute()
const router = useRouter()

const trackId = String(route.params['trackId'])
const stored = trackFromState(window.history.state, trackId)
/** Letra escolhida: vale só enquanto a página está aberta. */
const lyricsId = ref<number | null>(null)

// Achada uma vez, fica: a faixa sair das recentes não pode apagar uma cifra em digitação.
const track = ref(stored)
watch(
  () => [music.spotify?.track, ...(music.recent?.items ?? []).map((item) => item.track)],
  (tracks) => {
    track.value ??= tracks.find((item) => spotifyTrackIdFrom(item?.url ?? '') === trackId) ?? null
  },
  { immediate: true },
)
const terms = computed(() => track.value && searchTerms(track.value))
// Busca própria: na loja, a resposta da faixa atual apaga o erro das recentes.
const searching = ref(!stored)
const failed = computed(() => !music.spotify || !music.recent)
const needsAccount = computed(() => !music.recent?.connected || !!music.recent.issue)

async function find(): Promise<void> {
  searching.value = true
  await Promise.all([music.loadSpotify(), music.loadSpotifyRecent()])
  searching.value = false
}
onMounted(() => {
  if (!stored) void find()
})

// Já guardada (ou acabou de ser): a página dela tem a cifra, as listas e a letra escolhida.
const saved = computed(() =>
  store.songs.find((song) => song.spotifyTrackId === trackId && song.state === 'active'),
)
watch(
  saved,
  (song) => {
    if (song) void router.replace({ name: 'song', params: { songId: song.id } })
  },
  { immediate: true },
)
</script>

<template>
  <div class="space-y-6">
    <RouterLink
      :to="{ name: 'music' }"
      class="inline-flex min-h-6 items-center gap-2 text-sm underline underline-offset-4 pointer-coarse:min-h-11"
    >
      <ArrowLeft class="size-4" aria-hidden="true" />Voltar a Música
    </RouterLink>

    <Skeleton
      v-if="saved || (!store.loaded && !store.error)"
      label="Carregando a faixa…"
      :count="2"
      block-class="h-24"
    />
    <template v-else-if="!track || !terms">
      <Skeleton
        v-if="searching"
        label="Procurando a faixa no Spotify…"
        :count="2"
        block-class="h-24"
      />
      <template v-else-if="failed">
        <PageHeader title="Tocar no violão" />
        <p role="alert" class="text-sm text-destructive">
          Não foi possível procurar a faixa no Spotify. Verifique sua conexão e tente de novo.
        </p>
        <Button size="sm" @click="find">Tentar de novo</Button>
      </template>
      <PageHeader
        v-else-if="needsAccount"
        title="Faixa não encontrada"
        description="Para procurar a faixa, o Spotify precisa estar conectado. Volte a Música para conectar."
      />
      <PageHeader
        v-else
        title="Faixa não encontrada"
        description="Ela não está mais entre as recentes do Spotify, e o LifeOS não a guardou. Volte a Música e escolha outra."
      />
    </template>

    <template v-else>
      <PageHeader :title="track.name" :description="track.artist">
        <template #actions><SpotifyPlayButton :track-id="trackId" /></template>
      </PageHeader>
      <SpotifyTrackInfo :track-id="trackId" :title="track.name" :artist="track.artist" />
      <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="faixa-cifra" :class="sectionClass" class="space-y-4">
          <h2 id="faixa-cifra" :class="sectionTitleClass"><Guitar aria-hidden="true" />Cifra</h2>
          <TrackChords :track-id="trackId" />
          <PasteChart
            :title="track.name"
            :artist="track.artist"
            :terms="terms"
            :track-id="trackId"
            :lyrics-id="lyricsId"
          />
        </section>

        <section aria-labelledby="faixa-letra" :class="sectionClass" class="space-y-4">
          <h2 id="faixa-letra" :class="sectionTitleClass"><MicVocal aria-hidden="true" />Letra</h2>
          <SongLyrics
            v-bind="terms"
            :lyrics-id="lyricsId"
            :track-id="trackId"
            :auto-duration-ms="track.durationMs"
            @choose="lyricsId = $event"
          />
          <p class="text-xs text-muted-foreground">
            Ao abrir esta página, o título e o artista são enviados à LRCLIB para achar a letra.
          </p>
        </section>
      </div>
    </template>
  </div>
</template>
