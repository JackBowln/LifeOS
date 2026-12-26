<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Star } from 'lucide-vue-next'
import type { SpotifyTrack } from '@lifeos/contracts'
import { spotifyTrackIdFrom } from '@/core/music/chart.logic'
import { useSongsStore } from '@/core/music/songs.store'
import Carousel from '@/shared/ui/Carousel.vue'
import CoverImage from '@/shared/ui/CoverImage.vue'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/**
 * Favoritas em carrossel. A música guardada não tem imagem: a capa só aparece quando a mesma faixa
 * do Spotify está entre as que a página já carregou (ADR-136).
 */
const props = defineProps<{ tracks: SpotifyTrack[] }>()
const store = useSongsStore()

const active = computed(() => store.songs.filter((song) => song.state === 'active'))
const known = computed(
  () => new Map(props.tracks.map((track) => [spotifyTrackIdFrom(track.url ?? ''), track])),
)
const favorites = computed(() =>
  active.value
    .filter((song) => song.favorite)
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
    .map((song) => ({
      song,
      track: song.spotifyTrackId ? known.value.get(song.spotifyTrackId) : undefined,
    })),
)
</script>

<template>
  <section
    v-if="store.loaded && active.length"
    aria-labelledby="musica-favoritas"
    :class="sectionClass"
    class="space-y-3"
  >
    <h2 id="musica-favoritas" :class="sectionTitleClass"><Star aria-hidden="true" />Favoritas</h2>
    <p v-if="!favorites.length" :class="emptyClass">
      Marque a estrela ao lado de uma música para ela aparecer aqui.
    </p>
    <Carousel v-else label="Músicas favoritas">
      <li v-for="{ song, track } in favorites" :key="song.id" class="relative w-36 text-sm">
        <CoverImage
          :src="track?.imageUrl ?? null"
          :label="`Capa de ${track?.album ?? song.title}`"
          missing-label="Sem capa"
          class="size-36"
        />
        <RouterLink
          :to="{ name: 'song', params: { songId: song.id } }"
          class="mt-2 line-clamp-2 font-medium wrap-anywhere after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
          >{{ song.title }}</RouterLink
        >
        <span v-if="song.artist" class="block truncate text-muted-foreground">{{
          song.artist
        }}</span>
        <a
          v-if="track?.imageUrl && track.url"
          :href="track.url"
          target="_blank"
          rel="noopener noreferrer"
          class="relative z-10 inline-flex items-center py-1 text-xs underline underline-offset-4 pointer-coarse:py-3"
          >Abrir no Spotify<span class="sr-only">: {{ song.title }} (nova aba)</span></a
        >
      </li>
    </Carousel>
  </section>
</template>
