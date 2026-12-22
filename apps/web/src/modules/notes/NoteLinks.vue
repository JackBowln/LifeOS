<script setup lang="ts">
import { computed, useId } from 'vue'
import { FileText } from 'lucide-vue-next'
import { searchKeyOf, type Note } from '@lifeos/contracts'
import { noteName } from '@/core/notes/note-draft'
import { backlinksOf, linkedTitles, notesByTitle } from '@/core/notes/note-links'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import Button from '@/shared/ui/Button.vue'

/** Notas ligadas à nota aberta, nos dois sentidos. É também o caminho pelo teclado (ADR-105). */
const props = defineProps<{ noteId: string | null; body: string; notes: Note[] }>()
const emit = defineEmits<{ open: [note: Note] }>()

const id = useId()
const byTitle = computed(() => notesByTitle(props.notes))
const titles = computed(() => linkedTitles(props.body))
const links = computed(() => titles.value.flatMap((t) => byTitle.value.get(searchKeyOf(t)) ?? []))
const missing = computed(() => titles.value.filter((t) => !byTitle.value.has(searchKeyOf(t))))
const backlinks = computed(() =>
  props.noteId ? byUpdatedDesc(backlinksOf(props.noteId, props.notes)) : [],
)
const groups = computed(() =>
  [
    { key: 'cita', title: 'Links desta nota', notes: links.value, missing: missing.value },
    { key: 'citada', title: 'Notas que apontam para esta', notes: backlinks.value, missing: [] },
  ].filter((group) => group.notes.length + group.missing.length > 0),
)
</script>

<template>
  <section
    v-for="group in groups"
    :key="group.key"
    :aria-labelledby="`${id}-${group.key}`"
    class="space-y-2"
  >
    <h3 :id="`${id}-${group.key}`" class="text-sm font-semibold">{{ group.title }}</h3>
    <ul v-if="group.notes.length" class="flex flex-wrap gap-2">
      <li v-for="note in group.notes" :key="note.id" class="max-w-full">
        <Button variant="outline" size="sm" class="max-w-full" @click="emit('open', note)">
          <FileText class="size-4" aria-hidden="true" />
          <span class="truncate">{{ noteName(note) }}</span>
        </Button>
      </li>
    </ul>
    <p v-if="group.missing.length" class="text-sm wrap-anywhere text-muted-foreground">
      Sem nota com este título: {{ group.missing.join(', ') }}
    </p>
  </section>
</template>
