<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeft, MicVocal, Guitar, Pause, Pencil, Play, Star, Trash2 } from 'lucide-vue-next'
import { spotifyTrackIdFrom } from '@/core/music/chart.logic'
import { useMusicStore } from '@/core/music/music.store'
import { LICENSE_LABEL } from '@/core/music/songs.logic'
import { useSongsData, useSongsStore } from '@/core/music/songs.store'
import { useSpotifyWatch } from '@/core/music/spotify-watch'
import { showsControls } from '@/core/integrations/spotify.logic'
import { useToastStore } from '@/core/ui/toast.store'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import SongChart from './SongChart.vue'
import SongForm from './SongForm.vue'
import SongLists from './SongLists.vue'
import SongLyrics from './SongLyrics.vue'

/** Página da música (ADR-092): cifra, letra e reprodução pelo Spotify já conectado. */
useSongsData()
useSpotifyWatch()
const store = useSongsStore()
const toast = useToastStore()
const music = useMusicStore()
const route = useRoute()
const router = useRouter()

const editing = ref<'title' | 'chart' | null>(null)
const song = computed(() =>
  store.songs.find((item) => item.id === route.params['songId'] && item.state === 'active'),
)
watch(
  () => route.params['songId'],
  () => (editing.value = null),
)

const isCurrent = computed(
  () =>
    !!song.value?.spotifyTrackId &&
    spotifyTrackIdFrom(music.spotify?.track?.url ?? '') === song.value.spotifyTrackId,
)
const canPlay = computed(
  () => !!song.value?.spotifyTrackId && !!music.spotify?.canControl && !music.spotify.issue,
)
const isPlaying = computed(() => isCurrent.value && music.spotify?.state === 'playing')
const spotifyUrl = computed(() => {
  if (!song.value) return ''
  const { spotifyTrackId, title, artist } = song.value
  return spotifyTrackId
    ? `https://open.spotify.com/track/${spotifyTrackId}`
    : `https://open.spotify.com/search/${encodeURIComponent(`${title} ${artist}`.trim())}`
})

function toggle(): void {
  if (isPlaying.value) void music.controlSpotify('pause')
  // Pausada nesta mesma faixa: retoma de onde parou, em vez de recomeçar.
  else if (isCurrent.value && music.spotify?.state === 'paused') void music.controlSpotify('play')
  else void music.controlSpotify('play', song.value!.spotifyTrackId!)
}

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
          <Button v-if="canPlay" size="sm" :busy="music.spotifyBusy" @click="toggle">
            <Pause v-if="isPlaying" class="size-4" aria-hidden="true" />
            <Play v-else class="size-4" aria-hidden="true" />
            {{ isPlaying ? 'Pausar' : 'Tocar no Spotify' }}
          </Button>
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
        <div class="space-y-1 text-sm">
          <a
            :href="spotifyUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-block underline underline-offset-4"
          >
            {{ song.spotifyTrackId ? 'Abrir no Spotify' : 'Procurar no Spotify' }} (nova aba)
          </a>
          <p
            v-if="music.spotify?.connected && !song.spotifyTrackId"
            class="text-xs text-muted-foreground"
          >
            Para tocar daqui, cole o link da faixa em Editar.
          </p>
          <p
            v-else-if="music.spotify?.connected && !music.spotify.canControl"
            class="text-xs text-muted-foreground"
          >
            Para tocar daqui, permita o controle de reprodução na página Música.
          </p>
          <p
            v-else-if="canPlay && music.spotify && !showsControls(music.spotify)"
            class="text-xs text-muted-foreground"
          >
            Deixe o Spotify aberto em um aparelho antes de tocar.
          </p>
          <p v-if="song.spotifyTrackId && music.spotifyError" role="alert" class="text-destructive">
            {{ music.spotifyError }}
          </p>
          <p v-if="store.actionError" role="alert" class="text-destructive">
            {{ store.actionError }}
          </p>
        </div>

        <SongLists :key="song.id" :song="song" />

        <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="musica-cifra" :class="sectionClass" class="space-y-4">
            <h2 id="musica-cifra" :class="sectionTitleClass"><Guitar aria-hidden="true" />Cifra</h2>
            <template v-if="song.chart.trim()">
              <SongChart :key="song.id" :chart="song.chart" />
              <p class="text-xs break-words text-muted-foreground">
                Origem: {{ song.chartSource }}. Licença: {{ LICENSE_LABEL[song.chartLicense] }}.
              </p>
            </template>
            <div v-else :class="emptyClass">
              <p>Nenhuma cifra ainda. Cole a sua e mude o tom quando precisar.</p>
              <Button size="sm" @click="editing = 'chart'">Adicionar cifra</Button>
            </div>
          </section>

          <section aria-labelledby="musica-letra" :class="sectionClass" class="space-y-4">
            <h2 id="musica-letra" :class="sectionTitleClass">
              <MicVocal aria-hidden="true" />Letra
            </h2>
            <SongLyrics :song="song" />
          </section>
        </div>
      </template>
    </template>
  </div>
</template>
