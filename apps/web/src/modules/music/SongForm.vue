<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { SONG_LICENSES, type Song } from '@lifeos/contracts'
import { spotifyTrackIdFrom } from '@/core/music/chart.logic'
import { LICENSE_LABEL } from '@/core/music/songs.logic'
import { useSongsStore } from '@/core/music/songs.store'
import { useConfirmStore } from '@/core/ui/confirm.store'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import { sectionClass } from '@/shared/ui/section.variants'

/** Edição da música. Guarda a versão aberta: mudança feita em outra aba vira aviso, não sobrescrita. */
const props = defineProps<{ song: Song; focusChart: boolean }>()
const emit = defineEmits<{ close: [] }>()

const store = useSongsStore()
const confirm = useConfirmStore()
const original = props.song
const initial = {
  title: original.title,
  artist: original.artist,
  chart: original.chart,
  chartSource: original.chartSource,
  chartLicense: original.chartLicense,
  link: original.spotifyTrackId ? `https://open.spotify.com/track/${original.spotifyTrackId}` : '',
}
const form = reactive({ ...initial })
const linkError = ref<string | null>(null)
const chartField = ref<HTMLTextAreaElement | null>(null)
const titleField = ref<HTMLInputElement | null>(null)
const dirty = computed(() => JSON.stringify(form) !== JSON.stringify(initial))

async function mayLeave(): Promise<boolean> {
  if (!dirty.value) return true
  return confirm.ask({
    title: 'Descartar as mudanças desta música?',
    text: `O que você mudou em "${original.title}" ainda não foi salvo e será perdido.`,
    action: 'Descartar mudanças',
    destructive: true,
  })
}
let saved = false
onBeforeRouteLeave(() => saved || mayLeave())

async function save(): Promise<void> {
  const { link, ...fields } = form
  const spotifyTrackId = spotifyTrackIdFrom(link)
  linkError.value =
    link.trim() && !spotifyTrackId ? 'Cole o link de uma faixa do Spotify, ou deixe vazio.' : null
  if (linkError.value) return
  if (await store.update(original, { ...fields, spotifyTrackId })) {
    saved = true
    emit('close')
  }
}

async function cancel(): Promise<void> {
  if (!(await mayLeave())) return
  store.actionError = null
  saved = true
  emit('close')
}

onMounted(() => (props.focusChart ? chartField : titleField).value?.focus())
</script>

<template>
  <form
    :class="sectionClass"
    class="max-w-3xl space-y-4"
    novalidate
    aria-label="Editar música"
    @submit.prevent="save"
  >
    <div class="grid gap-4 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="editar-titulo" class="text-sm font-medium">Título</label>
        <input
          id="editar-titulo"
          ref="titleField"
          v-model="form.title"
          maxlength="200"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="editar-artista" class="text-sm font-medium">Artista (opcional)</label>
        <input id="editar-artista" v-model="form.artist" maxlength="200" :class="fieldClass" />
      </div>
    </div>

    <div class="space-y-1">
      <label for="editar-cifra" class="text-sm font-medium">Cifra ou letra</label>
      <p id="editar-cifra-ajuda" class="text-xs text-muted-foreground">
        Cole com os acordes na linha acima da letra, ou entre colchetes: [Am]texto. Só você vê.
      </p>
      <textarea
        id="editar-cifra"
        ref="chartField"
        v-model="form.chart"
        aria-describedby="editar-cifra-ajuda"
        rows="14"
        wrap="off"
        spellcheck="false"
        :class="areaClass"
        class="font-mono"
      />
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="editar-origem" class="text-sm font-medium">Origem da cifra</label>
        <input
          id="editar-origem"
          v-model="form.chartSource"
          maxlength="300"
          placeholder="Ex.: tirei de ouvido, songbook, site"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="editar-licenca" class="text-sm font-medium">Licença da cifra</label>
        <select id="editar-licenca" v-model="form.chartLicense" :class="fieldClass">
          <option v-for="license in SONG_LICENSES" :key="license" :value="license">
            {{ LICENSE_LABEL[license] }}
          </option>
        </select>
      </div>
    </div>

    <div class="space-y-1">
      <label for="editar-spotify" class="text-sm font-medium">Link no Spotify (opcional)</label>
      <input
        id="editar-spotify"
        v-model="form.link"
        type="url"
        placeholder="https://open.spotify.com/track/…"
        :aria-invalid="linkError ? 'true' : undefined"
        :aria-describedby="linkError ? 'editar-spotify-erro' : undefined"
        :class="fieldClass"
      />
      <p v-if="linkError" id="editar-spotify-erro" role="alert" class="text-sm text-destructive">
        {{ linkError }}
      </p>
    </div>

    <p v-if="store.actionError" role="alert" class="text-sm text-destructive">
      {{ store.actionError }}
    </p>
    <div class="flex flex-wrap gap-2">
      <Button type="submit" :busy="store.isBusy">Salvar música</Button>
      <Button variant="ghost" @click="cancel">Cancelar</Button>
    </div>
  </form>
</template>
