<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { BookmarkPlus, ListMusic } from 'lucide-vue-next'
import type { Song, SpotifyTrack } from '@lifeos/contracts'
import { spotifyTrackIdFrom } from '@/core/music/chart.logic'
import { useSongsData, useSongsStore } from '@/core/music/songs.store'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/** Músicas guardadas (ADR-092): lista, cadastro e lixeira. Cifra e letra ficam na página da música. */
const props = defineProps<{ track: SpotifyTrack | null }>()

useSongsData()
const store = useSongsStore()
const router = useRouter()
const title = ref('')
const artist = ref('')

const byTitle = (a: Song, b: Song) => a.title.localeCompare(b.title, 'pt-BR')
const active = computed(() => store.songs.filter((song) => song.state === 'active').sort(byTitle))
const deleted = computed(() => store.songs.filter((song) => song.state === 'deleted').sort(byTitle))

const trackId = computed(() => spotifyTrackIdFrom(props.track?.url ?? ''))
const trackSaved = computed(() =>
  active.value.some((song) => song.spotifyTrackId === trackId.value),
)

function contentText(song: Song): string {
  const parts = [song.chart.trim() ? 'Cifra' : '', song.lyricsId ? 'Letra' : ''].filter(Boolean)
  return parts.join(' e ') || 'Sem cifra nem letra'
}

async function add(input: Record<string, unknown>): Promise<void> {
  const id = await store.create(input)
  if (id) await router.push({ name: 'song', params: { songId: id } })
}

function addTrack(): void {
  if (!props.track) return
  void add({
    title: props.track.name.slice(0, 200),
    artist: props.track.artist.slice(0, 200),
    spotifyTrackId: trackId.value,
  })
}
</script>

<template>
  <section aria-labelledby="musica-guardadas" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="musica-guardadas" :class="sectionTitleClass">
        <ListMusic aria-hidden="true" />Minhas músicas
      </h2>
      <Button
        v-if="track && trackId && store.loaded && !trackSaved"
        variant="outline"
        size="sm"
        class="max-w-full"
        :busy="store.isBusy"
        @click="addTrack"
      >
        <BookmarkPlus class="size-4" aria-hidden="true" />
        <span class="truncate">Guardar {{ track.name }}</span>
      </Button>
    </div>

    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>
    <Skeleton
      v-else-if="!store.loaded"
      label="Carregando suas músicas…"
      :count="2"
      block-class="h-12"
    />
    <p v-else-if="active.length === 0" :class="emptyClass">
      Nenhuma música guardada. Adicione uma para ver a letra, colar a cifra e mudar o tom.
    </p>
    <ul v-else :class="ruledListClass" class="text-sm">
      <li v-for="song in active" :key="song.id">
        <RouterLink
          :to="{ name: 'song', params: { songId: song.id } }"
          class="flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 hover:bg-muted"
        >
          <span class="min-w-0 break-words">
            <span class="font-medium underline underline-offset-4">{{ song.title }}</span>
            <span v-if="song.artist" class="block text-muted-foreground">{{ song.artist }}</span>
          </span>
          <span class="text-xs text-muted-foreground">{{ contentText(song) }}</span>
        </RouterLink>
      </li>
    </ul>

    <form
      class="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
      novalidate
      @submit.prevent="add({ title, artist })"
    >
      <div class="space-y-1">
        <label for="musica-titulo" class="text-sm font-medium">Título</label>
        <input id="musica-titulo" v-model="title" maxlength="200" :class="fieldClass" />
      </div>
      <div class="space-y-1">
        <label for="musica-artista" class="text-sm font-medium">Artista (opcional)</label>
        <input id="musica-artista" v-model="artist" maxlength="200" :class="fieldClass" />
      </div>
      <Button type="submit" :busy="store.isBusy" :disabled="!store.loaded">Adicionar música</Button>
    </form>
    <p v-if="store.actionError" role="alert" class="text-sm text-destructive">
      {{ store.actionError }}
    </p>

    <details v-if="deleted.length" class="text-sm">
      <summary class="cursor-pointer py-1 pointer-coarse:py-3">
        Lixeira ({{ deleted.length }})
      </summary>
      <ul :class="ruledListClass" class="mt-2">
        <li
          v-for="song in deleted"
          :key="song.id"
          class="flex items-center justify-between gap-3 py-2"
        >
          <span class="min-w-0 break-words">{{ song.title }}</span>
          <Button
            variant="outline"
            size="sm"
            :aria-label="`Restaurar ${song.title}`"
            :busy="store.isBusy"
            @click="store.setState(song, 'active')"
          >
            Restaurar
          </Button>
        </li>
      </ul>
    </details>
  </section>
</template>
