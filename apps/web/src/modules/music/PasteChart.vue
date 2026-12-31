<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { SONG_LICENSES, SONG_TEXT_MAX, type SongLicense } from '@lifeos/contracts'
import { LICENSE_LABEL } from '@/core/music/songs.logic'
import { useSongsStore } from '@/core/music/songs.store'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useToastStore } from '@/core/ui/toast.store'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import { emptyClass } from '@/shared/ui/section.variants'
import CifraClubLink from './CifraClubLink.vue'

/**
 * Cifra colada na página de tocar. Salvar cria a música em Minhas músicas (ADR-155), e quem leva à
 * página dela é a de tocar, assim que a música aparece na lista.
 */
const props = defineProps<{
  title: string
  artist: string
  /** Como o Cifra Club deve ser buscado. */
  terms: { title: string; artist: string }
  trackId: string
  lyricsId: number | null
}>()
const store = useSongsStore()
const confirm = useConfirmStore()
const toast = useToastStore()

const open = ref(false)
const searched = ref(false)
const error = ref<string | null>(null)
const field = ref<HTMLTextAreaElement | null>(null)
const form = reactive({ chart: '', chartSource: '', chartLicense: 'protegida' as SongLicense })
const dirty = computed(() => open.value && form.chart.trim() !== '')

async function show(): Promise<void> {
  if (searched.value && !form.chartSource) form.chartSource = 'Cifra Club'
  open.value = true
  await nextTick()
  field.value?.focus()
}

async function mayLeave(): Promise<boolean> {
  if (!dirty.value) return true
  return confirm.ask({
    title: 'Descartar a cifra colada?',
    text: `A cifra de "${props.title}" ainda não foi salva e será perdida.`,
    action: 'Descartar cifra',
    destructive: true,
  })
}
// A música salva pode aparecer na lista antes de a gravação responder: a saída já está liberada.
let saving = false
onBeforeRouteLeave(() => saving || mayLeave())

async function save(): Promise<void> {
  error.value = form.chart.trim() ? null : 'Cole a cifra antes de salvar.'
  if (error.value) return
  saving = true
  const id = await store.create({
    ...form,
    title: props.title.slice(0, SONG_TEXT_MAX),
    artist: props.artist.slice(0, SONG_TEXT_MAX),
    spotifyTrackId: props.trackId,
    lyricsId: props.lyricsId,
  })
  if (id) toast.show({ text: `${props.title} foi salva em Minhas músicas.` })
  else saving = false
}

async function cancel(): Promise<void> {
  if (!(await mayLeave())) return
  Object.assign(form, { chart: '', chartSource: '', chartLicense: 'protegida' })
  error.value = store.actionError = null
  open.value = false
}
</script>

<template>
  <div v-if="!open" :class="emptyClass">
    <p>
      Para ter os acordes em cima da letra, procure no Cifra Club, copie e cole aqui. A busca envia
      só o título e o artista.
    </p>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <CifraClubLink v-bind="terms" @click="searched = true" />
      <Button size="sm" @click="show">Colar cifra</Button>
    </div>
  </div>
  <form v-else class="space-y-4" novalidate aria-label="Colar cifra" @submit.prevent="save">
    <CifraClubLink v-bind="terms" />
    <div class="space-y-1">
      <label for="colar-cifra" class="text-sm font-medium">Cifra</label>
      <p id="colar-cifra-ajuda" class="text-xs text-muted-foreground">
        Cole com os acordes na linha acima da letra, ou entre colchetes: [Am]texto. Só você vê.
      </p>
      <textarea
        id="colar-cifra"
        ref="field"
        v-model="form.chart"
        aria-describedby="colar-cifra-ajuda"
        rows="12"
        wrap="off"
        spellcheck="false"
        :class="areaClass"
        class="font-mono"
      />
    </div>
    <div class="grid gap-4 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="colar-origem" class="text-sm font-medium">Origem da cifra</label>
        <input
          id="colar-origem"
          v-model="form.chartSource"
          maxlength="300"
          placeholder="Ex.: Cifra Club, songbook"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="colar-licenca" class="text-sm font-medium">Licença da cifra</label>
        <select id="colar-licenca" v-model="form.chartLicense" :class="fieldClass">
          <option v-for="license in SONG_LICENSES" :key="license" :value="license">
            {{ LICENSE_LABEL[license] }}
          </option>
        </select>
      </div>
    </div>
    <p v-if="error || store.actionError" role="alert" class="text-sm text-destructive">
      {{ error ?? store.actionError }}
    </p>
    <div class="flex flex-wrap gap-2">
      <Button type="submit" :busy="store.isBusy">Salvar em Minhas músicas</Button>
      <Button variant="ghost" @click="cancel">Cancelar</Button>
    </div>
  </form>
</template>
