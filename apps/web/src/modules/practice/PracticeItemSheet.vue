<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { PRACTICE_KINDS, type PracticeItem, type PracticeKind } from '@lifeos/contracts'
import { useSongsStore } from '@/core/music/songs.store'
import { KIND_LABEL } from '@/core/practice/practice.logic'
import { usePracticeStore } from '@/core/practice/practice.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

/** Cria ou edita um livro ou estudo de violão (LIFE-103). A sessão do dia fica na página. */
const practice = usePracticeStore()
const songStore = useSongsStore()
const toast = useToastStore()

const editing = shallowRef<PracticeItem | null>(null)
const kind = ref<PracticeKind>('leitura')
const title = ref('')
const totalPages = ref<number | string>('')
const songId = ref('')
const notes = ref('')
const error = ref<string | null>(null)

const songs = computed(() =>
  songStore.songs
    .filter((song) => song.state === 'active')
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
)
const songById = computed(() => new Map(songs.value.map((song) => [song.id, song])))

function draft() {
  // v-model em input type="number" entrega número ou texto vazio; vazio vira "sem valor".
  const pages = String(totalPages.value).trim()
  return {
    kind: kind.value,
    title: title.value,
    totalPages: kind.value === 'leitura' && pages !== '' ? Number(pages) : null,
    songId: kind.value === 'violao' && songId.value ? songId.value : null,
    notes: notes.value,
  }
}
const { open: isOpen, dirty, dismiss, show, offline } = useDraftSheet(draft)

function open(item: PracticeItem | null = null): void {
  if (isOpen.value) return
  editing.value = item
  kind.value = item?.kind ?? 'leitura'
  title.value = item?.title ?? ''
  totalPages.value = item?.totalPages ?? ''
  songId.value = item?.songId ?? ''
  notes.value = item?.notes ?? ''
  error.value = null
  show()
}

/** Escolher a música já preenche o título, se ele ainda está vazio. */
function useSongTitle(): void {
  if (!title.value.trim()) title.value = songById.value.get(songId.value)?.title ?? ''
}

async function submit(): Promise<void> {
  error.value = null
  // O registro pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = practice.items.find((item) => item.id === editing.value?.id) ?? editing.value
  const ok = current
    ? await practice.updateItem(current, draft())
    : await practice.createItem(draft())
  if (!ok) {
    // O erro é desta folha: na página, ficaria repetido atrás dela.
    error.value = practice.actionError
    practice.clearActionError()
    return
  }
  isOpen.value = false
  toast.show({ text: editing.value ? 'Item salvo.' : 'Item criado.' })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar item' : 'Novo item'"
    :submit-label="editing ? 'Salvar item' : 'Criar item'"
    :dirty="dirty"
    :busy="practice.isBusy"
    :disabled="!practice.ready"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="pratica-tipo" class="text-sm font-medium">Tipo</label>
        <select id="pratica-tipo" v-model="kind" :class="fieldClass" :disabled="editing !== null">
          <option v-for="option in PRACTICE_KINDS" :key="option" :value="option">
            {{ KIND_LABEL[option] }}
          </option>
        </select>
      </div>
      <div v-if="kind === 'leitura'" class="space-y-1">
        <label for="pratica-total" class="text-sm font-medium">Total de páginas</label>
        <input
          id="pratica-total"
          v-model="totalPages"
          type="number"
          min="1"
          step="1"
          :class="fieldClass"
          placeholder="Opcional"
        />
      </div>
    </div>
    <div v-if="kind === 'violao'" class="space-y-1">
      <label for="pratica-musica" class="text-sm font-medium">Música (opcional)</label>
      <select
        id="pratica-musica"
        v-model="songId"
        :aria-describedby="songs.length === 0 ? 'pratica-musica-ajuda' : undefined"
        :class="fieldClass"
        @change="useSongTitle"
      >
        <option value="">Nenhuma</option>
        <option v-if="songId && !songById.has(songId)" :value="songId">
          {{ songStore.loaded ? 'Música na lixeira' : 'Carregando…' }}
        </option>
        <option v-for="song in songs" :key="song.id" :value="song.id">
          {{ song.title }}{{ song.artist ? ` (${song.artist})` : '' }}
        </option>
      </select>
      <p
        v-if="songStore.loaded && songs.length === 0"
        id="pratica-musica-ajuda"
        class="text-xs text-muted-foreground"
      >
        Guarde uma música em
        <RouterLink :to="{ name: 'music' }" class="underline underline-offset-4">Música</RouterLink>
        para escolher aqui.
      </p>
    </div>
    <div class="space-y-1">
      <label for="pratica-titulo" class="text-sm font-medium">Título</label>
      <input
        id="pratica-titulo"
        v-model="title"
        type="text"
        maxlength="200"
        :class="fieldClass"
        placeholder="Ex.: Dom Casmurro, Bossa nova em Sol"
      />
    </div>
    <div class="space-y-1">
      <label for="pratica-notas" class="text-sm font-medium">Notas</label>
      <textarea id="pratica-notas" v-model="notes" maxlength="2000" :class="areaClass" />
    </div>
    <p v-if="editing" class="text-xs text-muted-foreground">
      O tipo não muda depois de criado: as sessões dependem dele.
    </p>
  </FormSheet>
</template>
