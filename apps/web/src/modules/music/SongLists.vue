<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus, X } from 'lucide-vue-next'
import { SONG_LIST_NAME_MAX, type Song } from '@lifeos/contracts'
import { listNames, withList } from '@/core/music/songs.logic'
import { useSongsStore } from '@/core/music/songs.store'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Listas em que a música está (ADR-124). Escrever um nome novo cria a lista. */
const props = defineProps<{ song: Song }>()

const store = useSongsStore()
const name = ref('')
const existing = computed(() => listNames(store.songs.filter((song) => song.state === 'active')))
const suggestions = computed(() =>
  existing.value.filter((item) => !props.song.lists.includes(item)),
)

async function add(): Promise<void> {
  const lists = withList(props.song, name.value.trim(), existing.value)
  if (await store.update(props.song, { lists })) name.value = ''
}

function remove(list: string): void {
  void store.update(props.song, { lists: props.song.lists.filter((item) => item !== list) })
}
</script>

<template>
  <section aria-labelledby="musica-listas" :class="sectionClass" class="space-y-3">
    <h2 id="musica-listas" :class="sectionTitleClass">Listas</h2>
    <ul v-if="song.lists.length" class="flex flex-wrap gap-2 text-sm">
      <li
        v-for="list in song.lists"
        :key="list"
        class="inline-flex max-w-full items-center gap-1 rounded-md border border-border pl-3"
      >
        <span class="min-w-0 break-words">{{ list }}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          :aria-label="`Tirar da lista ${list}`"
          :disabled="store.isBusy"
          @click="remove(list)"
        >
          <X class="size-4" aria-hidden="true" />
        </Button>
      </li>
    </ul>
    <form class="flex max-w-md items-end gap-2" novalidate @submit.prevent="add">
      <div class="min-w-0 flex-1 space-y-1">
        <label for="musica-lista" class="text-xs text-muted-foreground">
          Nome de uma lista nova ou existente
        </label>
        <input
          id="musica-lista"
          v-model="name"
          list="musica-listas-existentes"
          :maxlength="SONG_LIST_NAME_MAX"
          autocomplete="off"
          :class="fieldClass"
        />
      </div>
      <Button type="submit" variant="outline" :busy="store.isBusy">
        <Plus class="size-4" aria-hidden="true" />Pôr na lista
      </Button>
    </form>
    <datalist id="musica-listas-existentes">
      <option v-for="item in suggestions" :key="item" :value="item" />
    </datalist>
  </section>
</template>
