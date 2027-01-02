<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  LRCLIB_HOST,
  getLyrics,
  searchLyrics,
  type Lyrics,
  type LyricsFailure,
} from '@/core/music/lrclib'
import { durationText } from '@/core/music/songs.logic'
import { exactLyrics } from '@/core/music/track'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { emptyClass, ruledListClass } from '@/shared/ui/section.variants'
import FollowLyrics from './FollowLyrics.vue'

/** Letra da LRCLIB (ADR-092): buscada na hora, com a origem ao lado. O texto não é guardado. */
const props = defineProps<{
  title: string
  artist: string
  /** Registro escolhido. Quem usa o componente decide se grava ou só guarda na tela. */
  lyricsId: number | null
  /** Faixa do Spotify que a letra pode acompanhar. */
  trackId: string | null
  busy?: boolean
  /** Com a duração da faixa, busca ao abrir e usa a versão exata, se houver (ADR-155). */
  autoDurationMs?: number
}>()
const emit = defineEmits<{ choose: [id: number | null] }>()

const lyrics = ref<Lyrics | null>(null)
const options = ref<Lyrics[]>([])
const loading = ref(false)
const failure = ref<string | null>(null)

const FAILURE_TEXT: Record<LyricsFailure, string> = {
  'not-found': 'Nenhuma letra encontrada na LRCLIB para este título e artista.',
  busy: 'A LRCLIB pediu uma pausa. Tente de novo em um minuto.',
  network: 'Não foi possível falar com a LRCLIB. Verifique sua conexão e tente de novo.',
}

async function load(id: number | null): Promise<void> {
  lyrics.value = null
  options.value = []
  failure.value = null
  if (id === null) return
  loading.value = true
  const result = await getLyrics(id)
  // A pessoa pode ter trocado de letra ou de música enquanto a resposta não vinha.
  if (props.lyricsId !== id) return
  loading.value = false
  if (result.ok) lyrics.value = result.value
  else
    failure.value =
      result.reason === 'not-found'
        ? 'Esta letra não está mais na LRCLIB. Busque outra.'
        : FAILURE_TEXT[result.reason]
}

async function search(durationMs?: number): Promise<void> {
  const { title, artist } = props
  failure.value = null
  options.value = []
  loading.value = true
  const result = await searchLyrics(title, artist)
  if (props.title !== title || props.artist !== artist) return
  loading.value = false
  if (!result.ok) {
    failure.value = FAILURE_TEXT[result.reason]
    return
  }
  const exact =
    durationMs === undefined ? null : exactLyrics(result.value, { title, artist, durationMs })
  if (exact) choose(exact.id)
  else options.value = result.value
}

function choose(id: number | null): void {
  if (id === props.lyricsId) options.value = []
  else emit('choose', id)
}

function detail(option: Lyrics): string {
  return [
    option.artist,
    option.album,
    option.duration ? durationText(option.duration) : null,
    option.text ? null : 'instrumental',
    option.lines.length ? 'com tempos' : null,
  ]
    .filter(Boolean)
    .join(', ')
}

watch(
  () => props.lyricsId,
  (id) => void load(id),
  { immediate: true },
)
if (props.autoDurationMs !== undefined && props.lyricsId === null) void search(props.autoDurationMs)
</script>

<template>
  <div class="space-y-4">
    <Skeleton v-if="loading" label="Buscando na LRCLIB…" :count="3" block-class="h-6" />
    <p v-if="failure" role="alert" class="text-sm text-destructive">{{ failure }}</p>

    <template v-if="lyrics && options.length === 0">
      <FollowLyrics v-if="lyrics.text" :key="lyrics.id" :lyrics="lyrics" :track-id="trackId" />
      <p v-else class="text-sm">Faixa instrumental, sem letra.</p>
      <p class="text-xs text-muted-foreground">
        Origem:
        <a
          :href="LRCLIB_HOST"
          target="_blank"
          rel="noopener noreferrer"
          class="underline underline-offset-4"
          >LRCLIB (nova aba)</a
        >, registro de {{ detail(lyrics) }}. Licença: a LRCLIB não informa, e a letra pode ter
        direitos autorais. O texto é buscado ao abrir a página e não fica guardado.
      </p>
    </template>

    <div v-else-if="!loading && options.length === 0 && lyricsId === null" :class="emptyClass">
      <p>
        Nenhuma letra escolhida. A busca envia só o título e o artista para a LRCLIB, uma base
        aberta e gratuita.
      </p>
    </div>

    <template v-if="options.length">
      <p class="text-sm">Escolha o registro da sua versão:</p>
      <ul :class="ruledListClass" class="text-sm">
        <li
          v-for="option in options"
          :key="option.id"
          class="flex items-center justify-between gap-3 py-2"
        >
          <span class="min-w-0 break-words">
            <span class="font-medium">{{ option.title }}</span>
            <span class="block text-xs text-muted-foreground">{{ detail(option) }}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            :aria-label="`Usar ${option.title}, ${detail(option)}`"
            :busy="busy"
            @click="choose(option.id)"
          >
            Usar
          </Button>
        </li>
      </ul>
    </template>

    <div v-if="!loading" class="flex flex-wrap gap-2">
      <Button v-if="options.length" variant="ghost" size="sm" @click="options = []">
        Cancelar
      </Button>
      <Button
        v-else
        :variant="lyricsId === null ? 'default' : 'outline'"
        size="sm"
        @click="search(lyricsId === null ? autoDurationMs : undefined)"
      >
        {{ lyricsId === null ? 'Buscar letra' : 'Trocar letra' }}
      </Button>
      <Button
        v-if="lyricsId !== null && options.length === 0"
        variant="ghost"
        size="sm"
        :busy="busy"
        @click="choose(null)"
      >
        Remover letra
      </Button>
    </div>
  </div>
</template>
