<script setup lang="ts">
import type { SpotifyRecent } from '@lifeos/contracts'
import Carousel from '@/shared/ui/Carousel.vue'
import CoverImage from '@/shared/ui/CoverImage.vue'
import SpotifyIcon from '@/shared/ui/SpotifyIcon.vue'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import TrackLink from './TrackLink.vue'
import { formatListenTime } from './listen-time'

/** Últimas faixas do Spotify. A capa fica inteira, com o texto embaixo e link para o Spotify (ADR-090). */
defineProps<{ items: SpotifyRecent['items'] }>()
</script>

<template>
  <section aria-labelledby="musica-recentes" :class="sectionClass" class="space-y-3">
    <h2 id="musica-recentes" :class="sectionTitleClass"><SpotifyIcon />Recentes</h2>
    <Carousel label="Faixas recentes">
      <li v-for="item in items" :key="item.playedAt" class="relative w-36 text-sm">
        <CoverImage
          :src="item.track.imageUrl"
          :label="`Capa de ${item.track.album ?? item.track.name}`"
          missing-label="Sem capa"
          class="size-36"
        />
        <a
          v-if="item.track.url"
          :href="item.track.url"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-2 line-clamp-2 font-medium wrap-anywhere after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
          >{{ item.track.name }}<span class="sr-only"> (abre no Spotify, em nova aba)</span></a
        >
        <span v-else class="mt-2 line-clamp-2 font-medium wrap-anywhere">{{
          item.track.name
        }}</span>
        <span class="block truncate text-muted-foreground">{{ item.track.artist }}</span>
        <span class="block text-xs text-muted-foreground">
          <span class="sr-only">Ouvida em </span>{{ formatListenTime(item.playedAt) }}
        </span>
        <!-- Acima do link da capa, que ocupa o cartão inteiro. -->
        <TrackLink :track="item.track" class="relative z-10 text-xs" />
      </li>
    </Carousel>
  </section>
</template>
