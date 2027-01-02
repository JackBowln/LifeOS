<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import { FileMusic } from 'lucide-vue-next'
import { SONG_LICENSES, type Song, type SongLicense, type SongScore } from '@lifeos/contracts'
import { isScoreName, packScore, SCORE_ACCEPT, SCORE_FILE_MAX } from '@/core/music/score-file'
import { loadScoreEngine, readScore } from '@/core/music/score-engine'
import { LICENSE_LABEL } from '@/core/music/songs.logic'
import { useSongsStore } from '@/core/music/songs.store'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import ScoreSheet from './ScoreSheet.vue'

/** Partitura ou tablatura da música (ADR-170), a partir de um arquivo da própria pessoa. */
const props = defineProps<{ song: Song }>()
const store = useSongsStore()
const confirm = useConfirmStore()
const toast = useToastStore()

const score = shallowRef<SongScore | null>(null)
const loaded = ref(false)
const loadError = ref<string | null>(null)
let stop: (() => void) | null = null
onMounted(() => {
  stop = store.watchScore(props.song.id, {
    onData(value) {
      score.value = value
      loaded.value = true
      loadError.value = null
    },
    onError: (message) => (loadError.value = message),
  })
})
onBeforeUnmount(() => stop?.())

const file = shallowRef<File | null>(null)
const form = reactive({ source: '', license: 'desconhecida' as SongLicense })
const error = ref<string | null>(null)
const reading = ref(false)
const {
  open,
  dirty,
  dismiss,
  show: openSheet,
  offline,
} = useDraftSheet(() => [form, file.value?.name])

function show(): void {
  file.value = null
  Object.assign(form, { source: '', license: 'desconhecida' })
  error.value = store.actionError = null
  openSheet()
}

function pick(event: Event): void {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
  error.value = null
}

/** Confere o arquivo antes de guardar: só entra o que dá para desenhar. */
async function packed(chosen: File): Promise<string | null> {
  if (!isScoreName(chosen.name)) {
    error.value =
      'Use um arquivo MusicXML (.musicxml, .xml, .mxl) ou Guitar Pro (.gp, .gp3 a .gp8).'
    return null
  }
  if (chosen.size > SCORE_FILE_MAX) {
    error.value = 'Use um arquivo de até 10 MB.'
    return null
  }
  const engine = await loadScoreEngine().catch(() => null)
  if (!engine) {
    error.value = 'Não foi possível carregar o leitor de partituras. Confira a conexão.'
    return null
  }
  try {
    const bytes = new Uint8Array(await chosen.arrayBuffer())
    readScore(engine, bytes)
    return await packScore(bytes)
  } catch {
    error.value = 'Não consegui ler este arquivo. Ele pode estar danificado.'
    return null
  }
}

async function save(): Promise<void> {
  error.value = null
  if (!file.value) {
    error.value = 'Escolha o arquivo.'
    return
  }
  if (!form.source.trim()) {
    error.value = 'Informe de onde veio o arquivo.'
    return
  }
  const chosen = file.value
  reading.value = true
  const data = await packed(chosen)
  reading.value = false
  if (!data) return
  if (
    !(await store.addScore(props.song.id, { ...form, fileName: chosen.name.slice(-200), data }))
  ) {
    error.value = store.actionError
    store.actionError = null
    return
  }
  open.value = false
  toast.show({ text: 'Partitura anexada.' })
}

async function remove(): Promise<void> {
  const accepted = await confirm.ask({
    title: 'Remover a partitura?',
    text: `"${score.value?.fileName}" sai desta música. Não dá para desfazer; guarde o arquivo se ainda precisar dele.`,
    action: 'Remover partitura',
    destructive: true,
  })
  if (accepted && (await store.removeScore(props.song.id)))
    toast.show({ text: 'Partitura removida.' })
}
</script>

<template>
  <section aria-labelledby="musica-partitura" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="musica-partitura" :class="sectionTitleClass">
        <FileMusic aria-hidden="true" />Partitura e tablatura
      </h2>
      <Button v-if="score" variant="ghost" size="sm" :busy="store.isBusy" @click="remove">
        Remover partitura
      </Button>
    </div>
    <p v-if="loadError" role="alert" class="text-sm text-destructive">{{ loadError }}</p>
    <template v-else-if="score">
      <ScoreSheet :key="score.createdAt" :data="score.data" :title="song.title" />
      <p class="text-xs break-words text-muted-foreground">
        {{ score.fileName }}. Origem: {{ score.source }}. Licença:
        {{ LICENSE_LABEL[score.license] }}.
      </p>
    </template>
    <div v-else-if="loaded" :class="emptyClass">
      <p>Nenhuma partitura ainda. Anexe um arquivo seu, MusicXML ou Guitar Pro.</p>
      <Button size="sm" @click="show">Anexar partitura</Button>
    </div>

    <FormSheet
      :open="open"
      title="Anexar partitura"
      submit-label="Anexar"
      :dirty="dirty"
      :busy="reading || store.isBusy"
      :offline="offline"
      :error="error"
      @dismiss="dismiss"
      @submit="save"
    >
      <div class="space-y-1">
        <label for="partitura-arquivo" class="block text-sm font-medium">
          Arquivo (MusicXML ou Guitar Pro)
        </label>
        <input
          id="partitura-arquivo"
          type="file"
          :accept="SCORE_ACCEPT"
          aria-describedby="partitura-arquivo-ajuda"
          class="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-2"
          @change="pick"
        />
        <p id="partitura-arquivo-ajuda" class="text-xs text-muted-foreground">
          Fica guardado na sua conta. Só você vê.
        </p>
      </div>
      <div class="space-y-1">
        <label for="partitura-origem" class="text-sm font-medium">Origem do arquivo</label>
        <input
          id="partitura-origem"
          v-model="form.source"
          maxlength="300"
          placeholder="Ex.: escrevi no MuseScore, songbook, site"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="partitura-licenca" class="text-sm font-medium">Licença do arquivo</label>
        <select id="partitura-licenca" v-model="form.license" :class="fieldClass">
          <option v-for="license in SONG_LICENSES" :key="license" :value="license">
            {{ LICENSE_LABEL[license] }}
          </option>
        </select>
      </div>
    </FormSheet>
  </section>
</template>
