<script setup lang="ts">
import { computed, ref } from 'vue'
import { NOTE_BODY_MAX, type Note } from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { byUpdatedDesc, matchesSearch } from '@/core/organization/organization.logic'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import MarkdownView from './MarkdownView.vue'

const organization = useOrganizationStore()

const query = ref('')
const showTrash = ref(false)
const selectedId = ref<string | null>(null)
const title = ref('')
const tags = ref('')
const body = ref('')
const feedback = ref<string | null>(null)
const formError = ref<string | null>(null)

const visible = computed(() =>
  byUpdatedDesc(
    organization.notes.filter(
      (note) =>
        note.state === (showTrash.value ? 'deleted' : 'active') &&
        matchesSearch(note.searchKey, query.value),
    ),
  ),
)

const selected = computed(
  () => organization.notes.find((note) => note.id === selectedId.value) ?? null,
)

function tagsFrom(text: string): string[] {
  return text
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '')
}

function open(note: Note): void {
  selectedId.value = note.id
  title.value = note.title
  tags.value = note.tags.join(', ')
  body.value = note.body
  feedback.value = null
  formError.value = null
}

function reset(): void {
  selectedId.value = null
  title.value = ''
  tags.value = ''
  body.value = ''
  formError.value = null
}

async function save(): Promise<void> {
  feedback.value = null
  formError.value = null
  const input = { title: title.value, tags: tagsFrom(tags.value), body: body.value }
  const current = selected.value
  const ok = current
    ? await organization.updateNote(current, input)
    : await organization.createNote(input)
  if (ok) {
    feedback.value = current ? 'Nota salva.' : 'Nota criada.'
    if (!current) reset()
  } else formError.value = organization.actionError
}

async function changeState(note: Note, state: 'active' | 'deleted'): Promise<void> {
  feedback.value = null
  const ok = await organization.setNoteState(note, state)
  if (ok) {
    feedback.value = state === 'deleted' ? 'Nota enviada para a lixeira.' : 'Nota restaurada.'
    if (selectedId.value === note.id) reset()
  } else formError.value = organization.actionError
}
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
    <section aria-labelledby="notas-lista" class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 id="notas-lista" class="text-base font-semibold">
          {{ showTrash ? 'Lixeira de notas' : 'Notas' }} ({{ visible.length }})
        </h2>
        <div class="flex gap-2">
          <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
            {{ showTrash ? 'Ver notas' : 'Ver lixeira' }}
          </Button>
          <Button size="sm" @click="reset">Nova nota</Button>
        </div>
      </div>
      <div class="space-y-1">
        <label for="notas-busca" class="text-sm font-medium">Buscar</label>
        <input
          id="notas-busca"
          v-model="query"
          type="search"
          :class="fieldClass"
          placeholder="Título, etiqueta ou texto"
        />
      </div>

      <p v-if="organization.error" role="alert" class="text-sm text-destructive">
        {{ organization.error }}
      </p>
      <p
        v-else-if="visible.length === 0"
        class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
      >
        {{
          showTrash
            ? 'A lixeira de notas está vazia.'
            : 'Nenhuma nota ainda. Crie a primeira ao lado.'
        }}
      </p>
      <ul v-else class="space-y-2">
        <li
          v-for="note in visible"
          :key="note.id"
          class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3"
          :class="selectedId === note.id ? 'ring-2 ring-ring' : ''"
        >
          <div class="min-w-0">
            <p class="truncate text-sm font-medium">{{ note.title }}</p>
            <p v-if="note.tags.length" class="truncate text-xs text-muted-foreground">
              {{ note.tags.map((tag) => `#${tag}`).join(' ') }}
            </p>
          </div>
          <div class="flex gap-2">
            <template v-if="!showTrash">
              <Button
                variant="outline"
                size="sm"
                :aria-label="`Abrir nota ${note.title}`"
                :disabled="organization.isBusy || !organization.workspaceReady"
                @click="open(note)"
                >Abrir</Button
              >
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Enviar para a lixeira: ${note.title}`"
                :disabled="organization.isBusy || !organization.workspaceReady"
                @click="changeState(note, 'deleted')"
                >Lixeira</Button
              >
            </template>
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar nota ${note.title}`"
              :disabled="organization.isBusy || !organization.workspaceReady"
              @click="changeState(note, 'active')"
              >Restaurar</Button
            >
          </div>
        </li>
      </ul>
    </section>

    <section
      aria-labelledby="notas-editor"
      class="space-y-4 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="notas-editor" class="text-base font-semibold">
        {{ selected ? 'Editar nota' : 'Nova nota' }}
      </h2>
      <form class="grid gap-3" novalidate @submit.prevent="save">
        <div class="space-y-1">
          <label for="nota-titulo" class="text-sm font-medium">Título</label>
          <input id="nota-titulo" v-model="title" type="text" :class="fieldClass" maxlength="200" />
        </div>
        <div class="space-y-1">
          <label for="nota-etiquetas" class="text-sm font-medium">Etiquetas</label>
          <input
            id="nota-etiquetas"
            v-model="tags"
            type="text"
            :class="fieldClass"
            placeholder="Separe por vírgula, até 10"
          />
        </div>
        <div class="space-y-1">
          <label for="nota-corpo" class="text-sm font-medium">Texto (Markdown)</label>
          <textarea
            id="nota-corpo"
            v-model="body"
            :class="areaClass"
            :maxlength="NOTE_BODY_MAX"
            rows="8"
            placeholder="# Título&#10;Use **negrito**, *itálico*, - listas e [links](https://)"
          />
        </div>
        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
        <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
        <div>
          <Button type="submit" :disabled="organization.isBusy || !organization.workspaceReady">{{
            selected ? 'Salvar alterações' : 'Criar nota'
          }}</Button>
        </div>
      </form>

      <section
        v-if="body.trim()"
        aria-label="Pré-visualização"
        class="space-y-2 border-t border-border pt-4"
      >
        <h3 class="text-sm font-semibold text-muted-foreground">Pré-visualização</h3>
        <MarkdownView :source="body" />
      </section>
    </section>
  </div>
</template>
