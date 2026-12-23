<script setup lang="ts">
import { ref, useId } from 'vue'
import type { PdfAnnotation } from '@lifeos/contracts'
import type { usePdfAnnotations } from '@/core/attachments/usePdfAnnotations'
import Button from '@/shared/ui/Button.vue'
import { areaClass } from '@/shared/ui/field.variants'

/** Criar, ver, editar e excluir as anotações do PDF aberto (ADR-116). */
const props = defineProps<{
  store: ReturnType<typeof usePdfAnnotations>
  page: number
  /** Trecho selecionado na página. Sem ele, a anotação vale para a página inteira. */
  selected: { from: number; to: number; quote: string } | null
}>()
const emit = defineEmits<{ clear: []; open: [page: number] }>()

const { annotations, error, busy } = props.store
const noteId = useId()
const note = ref('')
const editing = ref<{ id: string; note: string } | null>(null)
const removed = ref<string | null>(null)
const feedback = ref('')

const nameOf = (entry: PdfAnnotation): string => {
  const text = entry.quote.trim() || entry.note
  return text.length > 40 ? `${text.slice(0, 40)}…` : text
}

async function save(): Promise<void> {
  const { selected } = props
  feedback.value = ''
  const saved = await props.store.create({
    page: props.page,
    start: selected?.from ?? 0,
    end: selected?.to ?? 0,
    quote: selected?.quote ?? '',
    note: note.value,
  })
  if (!saved) return
  note.value = ''
  removed.value = null
  feedback.value = 'Anotação salva.'
  emit('clear')
}

async function saveEdit(entry: PdfAnnotation): Promise<void> {
  if (!editing.value || !(await props.store.updateNote(entry, editing.value.note))) return
  editing.value = null
  feedback.value = 'Anotação alterada.'
}

async function setDeleted(id: string, deleted: boolean): Promise<void> {
  if (!(await props.store.setDeleted(id, deleted))) return
  removed.value = deleted ? id : null
  feedback.value = deleted ? 'Anotação excluída.' : 'Anotação restaurada.'
}
</script>

<template>
  <div class="space-y-3 text-sm">
    <div class="space-y-2">
      <label :for="noteId" class="font-medium">Nova anotação na página {{ page }}</label>
      <blockquote v-if="selected" class="break-words border-l-2 border-primary pl-2">
        {{ selected.quote }}
      </blockquote>
      <p v-else class="text-muted-foreground">
        Selecione um trecho na página para destacá-lo, ou escreva sobre a página inteira.
      </p>
      <textarea :id="noteId" v-model="note" :class="areaClass"></textarea>
      <div class="flex flex-wrap gap-2">
        <Button size="sm" :busy="busy" @click="save">Salvar anotação</Button>
        <Button v-if="selected" variant="ghost" size="sm" @click="emit('clear')"
          >Tirar o trecho</Button
        >
      </div>
    </div>

    <p v-if="error" role="alert" class="text-destructive">{{ error }}</p>
    <div class="flex flex-wrap items-center gap-2">
      <p role="status">{{ feedback }}</p>
      <Button
        v-if="removed"
        variant="outline"
        size="sm"
        :busy="busy"
        @click="setDeleted(removed, false)"
        >Desfazer</Button
      >
    </div>

    <div class="space-y-1">
      <p class="font-medium">Minhas anotações ({{ annotations.length }})</p>
      <p class="text-muted-foreground">Só você vê. Elas não entram no arquivo.</p>
      <ul v-if="annotations.length" aria-label="Minhas anotações" class="divide-y divide-border">
        <li v-for="entry in annotations" :key="entry.id" class="space-y-1 py-2">
          <p class="text-xs text-muted-foreground">Página {{ entry.page }}</p>
          <blockquote v-if="entry.quote" class="break-words border-l-2 border-primary pl-2">
            {{ entry.quote }}
          </blockquote>
          <template v-if="editing?.id === entry.id">
            <textarea
              v-model="editing.note"
              :class="areaClass"
              :aria-label="`Texto da anotação: ${nameOf(entry)}`"
            ></textarea>
            <div class="flex flex-wrap gap-2">
              <Button size="sm" :busy="busy" @click="saveEdit(entry)">Salvar alteração</Button>
              <Button variant="ghost" size="sm" @click="editing = null">Cancelar edição</Button>
            </div>
          </template>
          <template v-else>
            <p v-if="entry.note" class="whitespace-pre-wrap break-words">{{ entry.note }}</p>
            <div class="flex flex-wrap gap-1">
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Ir para a anotação: ${nameOf(entry)}`"
                @click="emit('open', entry.page)"
                >Ir para a página</Button
              >
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Editar a anotação: ${nameOf(entry)}`"
                @click="editing = { id: entry.id, note: entry.note }"
                >Editar</Button
              >
              <Button
                variant="ghost"
                size="sm"
                :busy="busy"
                :aria-label="`Excluir a anotação: ${nameOf(entry)}`"
                @click="setDeleted(entry.id, true)"
                >Excluir</Button
              >
            </div>
          </template>
        </li>
      </ul>
    </div>
  </div>
</template>
