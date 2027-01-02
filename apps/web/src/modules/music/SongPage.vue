<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeft, MicVocal, Guitar, Pencil, Star, Trash2 } from 'lucide-vue-next'
import { parseChart } from '@/core/music/chart.logic'
import { LICENSE_LABEL } from '@/core/music/songs.logic'
import { useSongsData, useSongsStore } from '@/core/music/songs.store'
import { useSpotifyWatch } from '@/core/music/spotify-watch'
import { useToastStore } from '@/core/ui/toast.store'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import SongChart from './SongChart.vue'
import SongForm from './SongForm.vue'
import SongLists from './SongLists.vue'
import SongLyrics from './SongLyrics.vue'
import SongScore from './SongScore.vue'
import CifraClubLink from './CifraClubLink.vue'
import SpotifyPlayButton from './SpotifyPlayButton.vue'
import SpotifyTrackInfo from './SpotifyTrackInfo.vue'
import TrackChords from './TrackChords.vue'

/** Página da música (ADR-092): cifra, letra e reprodução pelo Spotify já conectado. */
useSongsData()
useSpotifyWatch()
const store = useSongsStore()
const toast = useToastStore()
const route = useRoute()
const router = useRouter()

const editing = ref<'title' | 'chart' | null>(null)
const song = computed(() =>
  store.songs.find((item) => item.id === route.params['songId'] && item.state === 'active'),
)
const chartLines = computed(() => parseChart(song.value?.chart ?? ''))
watch(
  () => route.params['songId'],
  () => (editing.value = null),
)

async function remove(): Promise<void> {
  const current = song.value
  if (!current) return
  const ok = await toast.removeWithUndo(current, {
    store,
    list: () => store.songs,
    remove: () => store.setState(current, 'deleted'),
    restore: (latest) => store.setState(latest, 'active'),
    removed: `${current.title} foi para a lixeira.`,
    restored: `${current.title} voltou da lixeira.`,
  })
  if (ok) await router.push({ name: 'music' })
}
</script>

<template>
  <div class="space-y-6">
    <RouterLink
      :to="{ name: 'music' }"
      class="inline-flex min-h-6 items-center gap-2 text-sm underline underline-offset-4 pointer-coarse:min-h-11"
    >
      <ArrowLeft class="size-4" aria-hidden="true" />Todas as músicas
    </RouterLink>

    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>
    <Skeleton
      v-else-if="!store.loaded"
      label="Carregando a música…"
      :count="2"
      block-class="h-24"
    />
    <PageHeader
      v-else-if="!song"
      title="Música não encontrada"
      description="Ela pode ter ido para a lixeira, no fim de Minhas músicas."
    />

    <template v-else>
      <PageHeader :title="song.title" :description="song.artist || undefined">
        <template v-if="!editing" #actions>
          <SpotifyPlayButton :track-id="song.spotifyTrackId" />
          <Button
            variant="outline"
            size="sm"
            :aria-pressed="song.favorite"
            :busy="store.isBusy"
            @click="store.update(song, { favorite: !song.favorite })"
          >
            <Star class="size-4" :class="{ 'fill-current': song.favorite }" aria-hidden="true" />
            Favorita
          </Button>
          <Button variant="outline" size="sm" @click="editing = 'title'">
            <Pencil class="size-4" aria-hidden="true" />Editar
          </Button>
          <Button variant="ghost" size="sm" :busy="store.isBusy" @click="remove">
            <Trash2 class="size-4" aria-hidden="true" />Lixeira
          </Button>
        </template>
      </PageHeader>

      <SongForm
        v-if="editing"
        :key="song.id"
        :song="song"
        :focus-chart="editing === 'chart'"
        @close="editing = null"
      />

      <template v-else>
        <SpotifyTrackInfo
          :track-id="song.spotifyTrackId"
          :title="song.title"
          :artist="song.artist"
        />
        <p v-if="store.actionError" role="alert" class="text-sm text-destructive">
          {{ store.actionError }}
        </p>

        <SongLists :key="song.id" :song="song" />

        <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="musica-cifra" :class="sectionClass" class="space-y-4">
            <h2 id="musica-cifra" :class="sectionTitleClass"><Guitar aria-hidden="true" />Cifra</h2>
            <template v-if="song.chart.trim()">
              <SongChart :key="song.id" :lines="chartLines" />
              <p class="text-xs break-words text-muted-foreground">
                Origem: {{ song.chartSource }}. Licença: {{ LICENSE_LABEL[song.chartLicense] }}.
              </p>
            </template>
            <template v-else>
              <TrackChords v-if="song.spotifyTrackId" :track-id="song.spotifyTrackId" />
              <div :class="emptyClass">
                <p>Nenhuma cifra ainda. Cole a sua e mude o tom quando precisar.</p>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <CifraClubLink :title="song.title" :artist="song.artist" />
                  <Button size="sm" @click="editing = 'chart'">Adicionar cifra</Button>
                </div>
              </div>
            </template>
          </section>

          <section aria-labelledby="musica-letra" :class="sectionClass" class="space-y-4">
            <h2 id="musica-letra" :class="sectionTitleClass">
              <MicVocal aria-hidden="true" />Letra
            </h2>
            <SongLyrics
              :key="song.id"
              :title="song.title"
              :artist="song.artist"
              :lyrics-id="song.lyricsId"
              :track-id="song.spotifyTrackId"
              :busy="store.isBusy"
              @choose="store.update(song, { lyricsId: $event })"
            />
          </section>
        </div>

        <SongScore :key="song.id" :song="song" />
      </template>
    </template>
  </div>
</template>
