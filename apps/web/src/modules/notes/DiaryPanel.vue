<script setup lang="ts">
import { computed, ref } from 'vue'
import { FileText, Lock, PenLine, RotateCcw, Trash2 } from 'lucide-vue-next'
import { JOURNAL_BODY_MAX, type JournalEntry } from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { matchesSearch } from '@/core/organization/organization.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { todayIn } from '@/core/work/work.logic'
import { env } from '@/core/config/env'
import { useToastStore } from '@/core/ui/toast.store'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import { dateText } from '@/shared/lib/format'

/**
 * Diário privado (ADR-042): entradas por data, visíveis só para a conta que as escreveu.
 * Nada é compartilhado com espaços, com outras pessoas nem com recursos de IA.
 */
const organization = useOrganizationStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)

const query = ref('')
const showTrash = ref(false)
const selectedId = ref<string | null>(null)
const date = ref(todayIn(timeZone.value))
const body = ref('')
const feedback = ref<string | null>(null)
const formError = ref<string | null>(null)

const visible = computed(() =>
  organization.journal
    .filter(
      (entry) =>
        entry.state === (showTrash.value ? 'deleted' : 'active') &&
        matchesSearch(entry.searchKey, query.value),
    )
    .sort((a, b) =>
      a.date === b.date ? (a.updatedAt < b.updatedAt ? 1 : -1) : a.date < b.date ? 1 : -1,
    ),
)

const selected = computed(
  () => organization.journal.find((entry) => entry.id === selectedId.value) ?? null,
)

function open(entry: JournalEntry): void {
  selectedId.value = entry.id
  date.value = entry.date
  body.value = entry.body
  feedback.value = null
  formError.value = null
}

function reset(): void {
  selectedId.value = null
  date.value = todayIn(timeZone.value)
  body.value = ''
  formError.value = null
}

async function save(): Promise<void> {
  feedback.value = null
  formError.value = null
  const input = { date: date.value, body: body.value }
  const current = selected.value
  const ok = current
    ? await organization.updateJournal(current, input)
    : await organization.createJournal(input)
  if (ok) {
    feedback.value = current ? 'Entrada salva.' : 'Entrada criada.'
    if (!current) body.value = ''
  } else formError.value = organization.actionError
}

async function changeState(entry: JournalEntry, state: 'active' | 'deleted'): Promise<void> {
  feedback.value = null
  if (state === 'deleted') {
    const removed = await toast.removeWithUndo(entry, {
      store: organization,
      list: () => organization.journal,
      remove: () => organization.setJournalState(entry, 'deleted'),
      restore: (latest) => organization.setJournalState(latest, 'active'),
      removed: 'Entrada enviada para a lixeira.',
      restored: 'Entrada restaurada.',
    })
    if (removed && selectedId.value === entry.id) reset()
    return
  }
  const ok = await organization.setJournalState(entry, state)
  if (ok) {
    feedback.value = 'Entrada restaurada.'
    if (selectedId.value === entry.id) reset()
  } else formError.value = organization.actionError
}
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
    <section aria-labelledby="diario-lista" :class="sectionClass" class="space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h2 id="diario-lista" :class="sectionTitleClass">
          {{ showTrash ? 'Lixeira do diário' : 'Entradas' }} ({{ visible.length }})
        </h2>
        <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
          <Trash2 v-if="!showTrash" class="size-4" aria-hidden="true" />
          {{ showTrash ? 'Ver entradas' : 'Ver lixeira' }}
        </Button>
      </div>
      <div class="space-y-1">
        <label for="diario-busca" class="text-sm font-medium">Buscar</label>
        <input
          id="diario-busca"
          v-model="query"
          type="search"
          :class="fieldClass"
          placeholder="Palavras do texto"
        />
      </div>
      <p v-if="organization.error" role="alert" class="text-sm text-destructive">
        {{ organization.error }}
      </p>
      <Skeleton v-else-if="!organization.loaded.journal" label="Carregando o diário…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{
          showTrash
            ? 'A lixeira do diário está vazia.'
            : 'Nenhuma entrada ainda. Escreva a primeira ao lado.'
        }}
      </p>
      <ul v-else :class="ruledListClass">
        <li
          v-for="entry in visible"
          :key="entry.id"
          class="space-y-2 px-3 py-3"
          :class="selectedId === entry.id ? 'bg-accent text-accent-foreground' : ''"
        >
          <p class="text-sm font-semibold tabular-nums">{{ dateText(entry.date) }}</p>
          <p class="line-clamp-3 whitespace-pre-line break-words text-sm">{{ entry.body }}</p>
          <div class="flex flex-wrap gap-2">
            <template v-if="!showTrash">
              <Button
                variant="outline"
                size="sm"
                :aria-label="`Abrir entrada de ${dateText(entry.date)}`"
                :disabled="organization.isBusy || !organization.personalReady"
                @click="open(entry)"
                ><FileText class="size-4" aria-hidden="true" />Abrir</Button
              >
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Enviar para a lixeira a entrada de ${dateText(entry.date)}`"
                :disabled="organization.isBusy || !organization.personalReady"
                @click="changeState(entry, 'deleted')"
                ><Trash2 class="size-4" aria-hidden="true" />Lixeira</Button
              >
            </template>
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar entrada de ${dateText(entry.date)}`"
              :disabled="organization.isBusy || !organization.personalReady"
              @click="changeState(entry, 'active')"
              ><RotateCcw class="size-4" aria-hidden="true" />Restaurar</Button
            >
          </div>
        </li>
      </ul>
    </section>

    <section aria-labelledby="diario-editor" :class="sectionClass" class="space-y-4">
      <h2 id="diario-editor" :class="sectionTitleClass">
        <PenLine aria-hidden="true" />
        {{ selected ? 'Editar entrada' : 'Nova entrada' }}
      </h2>
      <p class="flex items-center gap-2 text-sm text-muted-foreground">
        <Lock class="size-4 shrink-0" aria-hidden="true" />
        Privado: só você vê esta página. Não é compartilhado.
      </p>
      <form class="grid gap-3" novalidate @submit.prevent="save">
        <div class="space-y-1">
          <label for="diario-data" class="text-sm font-medium">Data</label>
          <input id="diario-data" v-model="date" type="date" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label for="diario-texto" class="text-sm font-medium">Como foi o dia?</label>
          <textarea
            id="diario-texto"
            v-model="body"
            :class="areaClass"
            :maxlength="JOURNAL_BODY_MAX"
            rows="14"
          />
        </div>
        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
        <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
        <div class="flex flex-wrap gap-2">
          <Button
            type="submit"
            :busy="organization.isBusy"
            :disabled="!organization.personalReady"
            >{{ selected ? 'Salvar alterações' : 'Adicionar entrada' }}</Button
          >
          <Button
            v-if="selected"
            variant="ghost"
            :disabled="organization.isBusy || !organization.personalReady"
            @click="reset"
            >Cancelar edição</Button
          >
        </div>
      </form>
    </section>
  </div>
</template>
