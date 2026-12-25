<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  Bold,
  Code,
  FileText,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  Maximize2,
  Minimize2,
  PenLine,
  Plus,
  Quote,
  RotateCcw,
  Strikethrough,
  Trash2,
} from 'lucide-vue-next'
import { NOTE_BODY_MAX, searchKeyOf, type Note, type NoteVersion } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useUiStore } from '@/core/ui/ui.store'
import { useCreateLink, useRecordLink } from '@/core/ui/useRecordLink'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { byUpdatedDesc, matchesSearch } from '@/core/organization/organization.logic'
import {
  NoteDraftSession,
  noteName,
  printOf,
  type NoteBase,
  type NoteFields,
  type NoteSnapshot,
  type NoteSyncStatus,
} from '@/core/notes/note-draft'
import { notesByTitle } from '@/core/notes/note-links'
import { browserStorage, createRecoveryStore, type RecoveryStore } from '@/core/notes/note-recovery'
import {
  applyEdit,
  continueList,
  insertLink,
  toggleBlock,
  toggleInline,
  type TextEdit,
} from '@/core/notes/markdown-format'
import { outbox } from '@/core/offline/outbox'
import { newRecordId } from '@/core/work/work.repo'
import { useToastStore } from '@/core/ui/toast.store'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  subsectionClass,
} from '@/shared/ui/section.variants'
import NoteEditor from './NoteEditor.vue'
import NoteExport from './NoteExport.vue'
import NoteHistory from './NoteHistory.vue'
import NoteLinks from './NoteLinks.vue'

/**
 * Notas com salvamento automático (docs/PROMPT_EVOLUCAO_LIFEOS.md, seção 1). A regra de gravação fica
 * em core/notes/note-draft; aqui só ligamos o formulário, o relógio e a cópia de recuperação.
 */

/** Intervalo do salvamento automático: a cada 5 s, só quando há mudança. */
const AUTOSAVE_MS = 5000

interface PendingDraft {
  /** Identificador da nota; a cópia de recuperação usa a mesma chave. */
  key: string
  fields: NoteFields
  savedAt: string
  /** Verdadeiro quando a nota ainda não existe na conta (só neste dispositivo). */
  isNew: boolean
}

const organization = useOrganizationStore()
const toast = useToastStore()
const auth = useAuthStore()
const preferences = usePreferencesStore()
const spaces = useSpacesStore()
const ui = useUiStore()

const query = ref('')
const showTrash = ref(false)
const formError = ref<string | null>(null)
const form = reactive({ title: '', tags: '', body: '' })
const view = ref<NoteSnapshot>({
  id: null,
  version: null,
  fields: { title: '', tags: [], body: '' },
  status: 'empty',
  savedAt: null,
})
const drafts = ref<PendingDraft[]>([])
/** Visual ou Markdown (ADR-095): os dois editam o mesmo texto. */
const mode = ref<'visual' | 'markdown'>('visual')
/** Muda a cada texto carregado, para o editor visual recomeçar sem o desfazer da nota anterior. */
const loadedText = ref(0)
const feedback = ref('')

let session: NoteDraftSession | null = null
/** Última versão gravada por esta tela, por nota. A lista pode ainda não ter chegado a ela. */
const savedHere = new Map<string, { version: number; fields: NoteFields }>()
let timer: ReturnType<typeof setInterval> | undefined
let loadingForm = false

const visible = computed(() =>
  byUpdatedDesc(
    organization.notes.filter(
      (note) =>
        note.state === (showTrash.value ? 'deleted' : 'active') &&
        matchesSearch(note.searchKey, query.value),
    ),
  ),
)

const editingExisting = computed(() => view.value.version !== null)

// A cópia da nota aberta some da lista quando é igual ao texto da tela (ela não precisa de decisão).
const visibleDrafts = computed(() =>
  drafts.value.filter(
    (draft) => draft.key !== view.value.id || printOf(draft.fields) !== printOf(view.value.fields),
  ),
)

const savedNote = computed(() =>
  view.value.id ? (organization.notes.find((note) => note.id === view.value.id) ?? null) : null,
)

const STATUS_TEXT: Record<NoteSyncStatus, string> = {
  empty: '',
  local: 'Neste dispositivo. Escreva um título ou um texto para salvar na conta.',
  pending: 'Alterações ainda não enviadas',
  saving: 'Salvando…',
  saved: 'Salvo',
  conflict: 'Conflito',
  trashed: 'Esta nota está na lixeira. Ela não é mais salva.',
  failed: 'Falha — tentar novamente',
}

const statusText = computed(() => {
  const { id, status, savedAt } = view.value
  if (status === 'saved' && savedAt) {
    if (outbox.entries.value.some((write) => write.id === id && write.status === 'pending'))
      return 'Salvo neste aparelho. Vai para a conta quando a conexão voltar.'
    return `Salvo às ${savedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
  }
  return STATUS_TEXT[status]
})

/** Conflito e falha são anunciados de imediato; o salvamento de cada ciclo não é anunciado. */
const needsAttention = computed(
  () => view.value.status === 'conflict' || view.value.status === 'failed',
)

function fieldsFromForm(): NoteFields {
  return {
    title: form.title,
    tags: form.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag !== ''),
    body: form.body,
  }
}

function fieldsOfNote(note: Note): NoteFields {
  return { title: note.title, tags: [...note.tags], body: note.body }
}

/** Preenche o formulário sem disparar edição: só a ação do usuário muda o texto na sessão. */
function setForm(fields: NoteFields): void {
  loadingForm = true
  form.title = fields.title
  form.tags = fields.tags.join(', ')
  form.body = fields.body
  loadingForm = false
  loadedText.value += 1
}

function recoveryStore(): RecoveryStore {
  const scope = `${auth.user?.uid ?? 'anonimo'}/${organization.currentWorkspaceId() ?? 'sem-espaco'}`
  return createRecoveryStore(browserStorage(), scope)
}

/** Nota que recebeu uma versão antiga: a próxima gravação guarda o texto que ela substitui. */
let restoring: string | null = null
const historyRevision = ref(0)
const restoreBusy = ref(false)

async function restoreVersion(entry: NoteVersion): Promise<void> {
  const current = session
  if (!current || restoreBusy.value) return
  restoreBusy.value = true
  feedback.value = ''
  try {
    // O que ainda não foi enviado precisa estar na conta para entrar no histórico.
    await current.flush()
    if (session !== current || current.snapshot().status !== 'saved') return
    const fields = { title: entry.title, tags: [...entry.tags], body: entry.body }
    if (printOf(fields) === printOf(current.snapshot().fields)) {
      feedback.value = 'A nota já está igual a essa versão.'
      return
    }
    restoring = current.snapshot().id
    setForm(fields)
    current.edit(fields)
    await current.flush()
    if (current.snapshot().status === 'saved') {
      feedback.value = 'Versão restaurada. O texto que estava aqui foi para as versões anteriores.'
    }
  } finally {
    restoreBusy.value = false
  }
}

/** Mostra o estado da sessão ativa. Sessões antigas só limpam a cópia de recuperação ao salvar. */
function startSession(base: NoteBase): void {
  const next: NoteDraftSession = new NoteDraftSession(
    {
      save: async (input) => {
        const keepCurrent = restoring === input.id
        const outcome = await organization.saveNoteDraft({ ...input, keepCurrent })
        if (keepCurrent && outcome.kind === 'saved') {
          restoring = null
          historyRevision.value += 1
        }
        return outcome
      },
      newId: () => newRecordId(),
      now: () => new Date(),
      onChange: () => {
        const snapshot = next.snapshot()
        if (snapshot.status === 'saved' && snapshot.id) {
          recoveryStore().remove(snapshot.id)
          if (snapshot.version !== null) {
            savedHere.set(snapshot.id, { version: snapshot.version, fields: snapshot.fields })
          }
        }
        if (session === next) view.value = snapshot
      },
    },
    base,
  )
  session = next
  view.value = next.snapshot()
}

/**
 * Sai da nota atual. A gravação pendente dela continua até o fim; quem abre outra nota espera por ela,
 * para ler a versão já salva e não uma anterior.
 */
let leaving: Promise<void> = Promise.resolve()

function detach(): Promise<void> {
  const previous = session
  session = null
  // Encadeado: uma saída nova não pode apagar a espera de uma saída anterior ainda em andamento.
  if (previous) leaving = leaving.then(() => previous.flush())
  return leaving
}

function newNote(): void {
  void detach()
  setForm({ title: '', tags: [], body: '' })
  formError.value = null
  startSession({ id: null, version: null, fields: { title: '', tags: [], body: '' }, synced: true })
  refreshDrafts()
}

async function openNote(note: Note): Promise<void> {
  await detach()
  const known = savedHere.get(note.id)
  const latest =
    known && known.version > note.version
      ? known
      : { version: note.version, fields: fieldsOfNote(note) }
  setForm(latest.fields)
  formError.value = null
  startSession({ id: note.id, version: latest.version, fields: latest.fields, synced: true })
  refreshDrafts()
}

const editorHeading = ref<HTMLElement | null>(null)

/** O link clicado some com a troca de nota: o foco vai para o início da que abriu. */
async function followLink(note: Note): Promise<void> {
  feedback.value = ''
  await openNote(note)
  await nextTick()
  editorHeading.value?.focus()
}

/** Vindo da busca: a nota precisa estar ativa no espaço aberto. */
async function openById(id: string): Promise<void> {
  const note = organization.notes.find((entry) => entry.id === id && entry.state === 'active')
  if (note) await followLink(note)
  else feedback.value = 'Essa nota não está mais neste espaço.'
}

async function openLinkedTitle(title: string): Promise<void> {
  const note = notesByTitle(organization.notes).get(searchKeyOf(title))
  if (note) await followLink(note)
  else feedback.value = `Nenhuma nota com o título "${title}".`
}

/**
 * Cópias de recuperação que ainda não estão na conta (isNew) ou que diferem da nota salva.
 * Nota da lixeira não aparece aqui: ela não é mais gravada.
 */
function refreshDrafts(): void {
  drafts.value = recoveryStore()
    .list()
    .flatMap((entry): PendingDraft[] => {
      const note = organization.notes.find((item) => item.id === entry.noteKey)
      if (note && note.state !== 'active') return []
      if (note && printOf(fieldsOfNote(note)) === printOf(entry.fields)) return []
      const isNew = note === undefined
      return [{ key: entry.noteKey, fields: entry.fields, savedAt: entry.savedAt, isNew }]
    })
}

async function restoreDraft(draft: PendingDraft): Promise<void> {
  if (draft.isNew) {
    void detach()
    setForm(draft.fields)
    startSession({ id: draft.key, version: null, fields: draft.fields, synced: false })
  } else {
    const note = organization.notes.find((item) => item.id === draft.key)
    if (!note) return
    await openNote(note)
    setForm(draft.fields)
    session?.edit(draft.fields)
  }
  refreshDrafts()
}

function discardDraft(draft: PendingDraft): void {
  recoveryStore().remove(draft.key)
  refreshDrafts()
}

async function saveNow(): Promise<void> {
  formError.value = null
  if (!session) return
  if (session.snapshot().status === 'local') {
    formError.value = 'Escreva um título ou um texto para salvar esta nota na conta.'
    return
  }
  await session.flush()
}

async function changeState(note: Note, state: 'active' | 'deleted'): Promise<void> {
  if (state === 'deleted' && view.value.id === note.id) {
    await session?.flush()
    newNote()
  }
  feedback.value = ''
  if (state === 'deleted')
    await toast.removeWithUndo(note, {
      store: organization,
      list: () => organization.notes,
      remove: () => organization.setNoteState(note, 'deleted'),
      restore: (latest) => organization.setNoteState(latest, 'active'),
      removed: 'Nota enviada para a lixeira.',
      restored: 'Nota restaurada.',
    })
  else if (await organization.setNoteState(note, state)) feedback.value = 'Nota restaurada.'
  refreshDrafts()
}

/**
 * Conflito: a versão salva na conta vira o texto da tela. O texto local vai para a cópia de
 * recuperação, então nada se perde e ele pode ser restaurado pela lista de rascunhos.
 */
function loadSavedVersion(): void {
  const remote = savedNote.value
  const current = session
  if (!remote || !current) return
  const mine = current.snapshot().fields
  current.adoptRemote({ version: remote.version, fields: fieldsOfNote(remote) })
  setForm(fieldsOfNote(remote))
  recoveryStore().write(remote.id, mine, new Date().toISOString())
  refreshDrafts()
}

/** Conflito ou lixeira: a sua versão vira uma nota nova. A nota original não é alterada. */
function saveMineAsCopy(): void {
  const current = session
  if (!current) return
  const base = current.detachAsCopy()
  void detach()
  setForm(base.fields)
  startSession(base)
  if (base.id) recoveryStore().write(base.id, base.fields, new Date().toISOString())
  refreshDrafts()
}

function onFormEdit(): void {
  if (loadingForm || !session) return
  session.edit(fieldsFromForm())
  const id = session.snapshot().id
  if (id) recoveryStore().write(id, session.snapshot().fields, new Date().toISOString())
}

function onShortcut(event: KeyboardEvent): void {
  if (event.key.toLowerCase() === 's' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    void saveNow()
  }
}

/** Esc sai do foco, a não ser que já tenha fechado um menu ou a busca. */
function onEscape(event: KeyboardEvent): void {
  if (ui.focusMode && !event.defaultPrevented) ui.setFocusMode(false)
}

type EditMaker = (value: string, from: number, to: number) => TextEdit

/** Botões da barra de formatação (ADR-080). Cada um age sobre a seleção do campo do corpo. */
const FORMAT_BUTTONS: { label: string; icon: typeof Bold; make: EditMaker }[] = [
  { label: 'Negrito (Ctrl+B)', icon: Bold, make: (v, f, t) => toggleInline(v, f, t, 'bold') },
  { label: 'Itálico (Ctrl+I)', icon: Italic, make: (v, f, t) => toggleInline(v, f, t, 'italic') },
  { label: 'Riscado', icon: Strikethrough, make: (v, f, t) => toggleInline(v, f, t, 'strike') },
  { label: 'Código', icon: Code, make: (v, f, t) => toggleInline(v, f, t, 'code') },
  { label: 'Título', icon: Heading2, make: (v, f, t) => toggleBlock(v, f, t, 'heading') },
  { label: 'Lista', icon: List, make: (v, f, t) => toggleBlock(v, f, t, 'bullet') },
  {
    label: 'Lista numerada',
    icon: ListOrdered,
    make: (v, f, t) => toggleBlock(v, f, t, 'numbered'),
  },
  { label: 'Checklist', icon: ListChecks, make: (v, f, t) => toggleBlock(v, f, t, 'check') },
  { label: 'Citação', icon: Quote, make: (v, f, t) => toggleBlock(v, f, t, 'quote') },
  { label: 'Link', icon: LinkIcon, make: (v, f, t) => insertLink(v, f, t) },
]

const bodyField = ref<HTMLTextAreaElement | null>(null)

/**
 * Troca o trecho do corpo pela edição. execCommand mantém o desfazer do campo, mas só para inserir:
 * no WebKit, apagar pelo execCommand leva também a quebra de linha vizinha. Remoções e falhas
 * trocam direto e avisam o formulário pelo evento de entrada, para o v-model ler o novo texto.
 */
function applyToBody(edit: TextEdit): void {
  const el = bodyField.value
  if (!el) return
  if (applyEdit(el.value, edit).length > NOTE_BODY_MAX) {
    formError.value = `O texto passa do limite de ${NOTE_BODY_MAX} caracteres.`
    return
  }
  el.focus()
  el.setSelectionRange(edit.from, edit.to)
  if (edit.text === '' || !document.execCommand('insertText', false, edit.text)) {
    el.setRangeText(edit.text, edit.from, edit.to, 'end')
    el.dispatchEvent(new Event('input'))
  }
  el.setSelectionRange(edit.selectStart, edit.selectEnd)
}

function editSelection(make: EditMaker): void {
  const el = bodyField.value
  if (el) applyToBody(make(el.value, el.selectionStart, el.selectionEnd))
}

/** Ctrl/⌘+B e Ctrl/⌘+I na caixa de texto; Enter continua a lista da linha atual. */
function onBodyKeydown(event: KeyboardEvent): void {
  if (event.isComposing || event.altKey) return
  const el = bodyField.value
  if (!el) return
  const mod = event.metaKey || event.ctrlKey
  if (mod && (event.key === 'b' || event.key === 'i')) {
    event.preventDefault()
    const mark = event.key === 'b' ? 'bold' : 'italic'
    editSelection((v, f, t) => toggleInline(v, f, t, mark))
    return
  }
  if (event.key === 'Enter' && !mod && !event.shiftKey && el.selectionStart === el.selectionEnd) {
    const edit = continueList(el.value, el.selectionStart)
    if (edit) {
      event.preventDefault()
      applyToBody(edit)
    }
  }
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  const status = view.value.status
  if (status === 'pending' || status === 'saving') {
    event.preventDefault()
    event.returnValue = ''
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden') void session?.flush()
}

watch(form, onFormEdit, { deep: true, flush: 'sync' })
watch(
  () => organization.notes,
  () => refreshDrafts(),
  { deep: true },
)

onMounted(() => {
  newNote()
  useRecordLink('nota', () => organization.loaded.notes, openById)
  useCreateLink(
    () => true,
    () => {
      newNote()
      return 'nota-titulo'
    },
  )
  timer = setInterval(() => {
    void session?.tick()
  }, AUTOSAVE_MS)
  window.addEventListener('beforeunload', onBeforeUnload)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  ui.setFocusMode(false)
  if (timer) clearInterval(timer)
  window.removeEventListener('beforeunload', onBeforeUnload)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  void detach()
})
</script>

<template>
  <div
    class="grid grid-cols-1 items-start gap-6"
    :class="ui.focusMode ? 'mx-auto max-w-3xl' : 'lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]'"
  >
    <section
      v-show="!ui.focusMode"
      aria-labelledby="notas-lista"
      :class="sectionClass"
      class="space-y-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="notas-lista" :class="sectionTitleClass">
          {{ showTrash ? 'Lixeira de notas' : 'Notas' }} ({{ visible.length }})
        </h2>
        <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>
        <div class="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
            <Trash2 v-if="!showTrash" class="size-4" aria-hidden="true" />
            {{ showTrash ? 'Ver notas' : 'Ver lixeira' }}
          </Button>
          <Button variant="outline" size="sm" @click="newNote">
            <Plus class="size-4" aria-hidden="true" />Nova nota
          </Button>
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
      <Skeleton v-else-if="!organization.loaded.notes" label="Carregando notas…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{
          showTrash
            ? 'A lixeira de notas está vazia.'
            : 'Nenhuma nota ainda. Crie a primeira ao lado.'
        }}
      </p>
      <ul v-else :class="ruledListClass">
        <li
          v-for="note in visible"
          :key="note.id"
          class="flex items-center justify-between gap-2 px-3 py-2.5"
          :class="view.id === note.id ? 'bg-accent text-accent-foreground' : ''"
        >
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium" :title="noteName(note)">{{ noteName(note) }}</p>
            <p v-if="note.tags.length" class="truncate text-xs text-muted-foreground">
              {{ note.tags.map((tag) => `#${tag}`).join(' ') }}
            </p>
          </div>
          <div class="flex shrink-0 gap-1">
            <template v-if="!showTrash">
              <Button
                variant="outline"
                size="sm"
                :aria-label="`Abrir nota ${noteName(note)}`"
                :disabled="organization.isBusy || !organization.workspaceReady"
                @click="openNote(note)"
                ><FileText class="size-4" aria-hidden="true" />Abrir</Button
              >
              <Button
                variant="ghost"
                size="icon-sm"
                title="Lixeira"
                :aria-label="`Enviar para a lixeira: ${noteName(note)}`"
                :disabled="organization.isBusy || !organization.workspaceReady"
                @click="changeState(note, 'deleted')"
                ><Trash2 class="size-4" aria-hidden="true"
              /></Button>
            </template>
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar nota ${noteName(note)}`"
              :disabled="organization.isBusy || !organization.workspaceReady"
              @click="changeState(note, 'active')"
              ><RotateCcw class="size-4" aria-hidden="true" />Restaurar</Button
            >
          </div>
        </li>
      </ul>
    </section>

    <section
      aria-labelledby="notas-editor"
      :class="sectionClass"
      class="space-y-4"
      @keydown="onShortcut"
      @keydown.esc="onEscape"
    >
      <div class="flex items-center justify-between gap-2">
        <h2
          id="notas-editor"
          ref="editorHeading"
          tabindex="-1"
          :class="sectionTitleClass"
          class="scroll-mt-24"
        >
          <PenLine aria-hidden="true" />
          {{ editingExisting ? 'Editar nota' : 'Nova nota' }}
        </h2>
        <Button variant="ghost" size="sm" @click="ui.setFocusMode(!ui.focusMode)">
          <component :is="ui.focusMode ? Minimize2 : Maximize2" class="size-4" aria-hidden="true" />
          {{ ui.focusMode ? 'Sair do foco' : 'Modo foco' }}
        </Button>
      </div>

      <section
        v-if="visibleDrafts.length && !ui.focusMode"
        aria-labelledby="notas-rascunhos"
        :class="subsectionClass"
        class="space-y-2"
      >
        <h3 id="notas-rascunhos" class="text-sm font-semibold">Rascunhos neste dispositivo</h3>
        <ul class="space-y-2 text-sm">
          <li
            v-for="draft in visibleDrafts"
            :key="draft.key"
            class="flex flex-wrap items-center justify-between gap-2"
          >
            <span class="min-w-0 truncate">
              {{ noteName(draft.fields) }}
              <span class="text-xs text-muted-foreground">
                ({{ draft.isNew ? 'não salvo na conta' : 'mais recente que a versão salva' }})
              </span>
            </span>
            <span class="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" @click="restoreDraft(draft)">Restaurar</Button>
              <Button variant="ghost" size="sm" @click="discardDraft(draft)">Descartar</Button>
            </span>
          </li>
        </ul>
      </section>

      <form class="grid grid-cols-1 gap-3" novalidate @submit.prevent="saveNow">
        <div class="space-y-1">
          <label for="nota-titulo" class="text-sm font-medium">Título</label>
          <input
            id="nota-titulo"
            v-model="form.title"
            type="text"
            :class="fieldClass"
            class="font-semibold"
            maxlength="200"
          />
        </div>
        <div v-show="!ui.focusMode" class="space-y-1">
          <label for="nota-etiquetas" class="text-sm font-medium">Etiquetas</label>
          <input
            id="nota-etiquetas"
            v-model="form.tags"
            type="text"
            :class="fieldClass"
            placeholder="Separe por vírgula, até 10"
          />
        </div>
        <div class="space-y-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label v-if="mode === 'markdown'" for="nota-corpo" class="text-sm font-medium"
              >Texto (Markdown)</label
            >
            <span v-else id="nota-corpo-rotulo" class="text-sm font-medium">Texto</span>
            <div role="group" aria-label="Modo do editor" class="flex flex-wrap gap-1">
              <Button
                v-for="option in [
                  { value: 'visual', label: 'Visual' },
                  { value: 'markdown', label: 'Markdown' },
                ] as const"
                :key="option.value"
                variant="ghost"
                size="sm"
                :aria-pressed="mode === option.value"
                class="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                @click="mode = option.value"
                >{{ option.label }}</Button
              >
            </div>
          </div>
          <NoteEditor
            v-if="mode === 'visual'"
            :key="loadedText"
            v-model="form.body"
            input-id="nota-corpo"
            labelledby="nota-corpo-rotulo"
            @open-link="openLinkedTitle"
          />
          <template v-else>
            <div
              role="toolbar"
              aria-label="Formatação do texto"
              aria-controls="nota-corpo"
              class="flex flex-wrap gap-1 rounded-md bg-muted p-1"
            >
              <Button
                v-for="item in FORMAT_BUTTONS"
                :key="item.label"
                variant="ghost"
                size="icon-sm"
                :title="item.label"
                :aria-label="item.label"
                @click="editSelection(item.make)"
              >
                <component :is="item.icon" :size="16" aria-hidden="true" />
              </Button>
            </div>
            <textarea
              id="nota-corpo"
              ref="bodyField"
              v-model="form.body"
              :class="areaClass"
              :maxlength="NOTE_BODY_MAX"
              rows="16"
              placeholder="# Título&#10;Use **negrito**, *itálico*, - listas e [links](https://)"
              @keydown="onBodyKeydown"
            />
          </template>
        </div>
        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
        <div class="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            :busy="organization.isBusy || view.status === 'saving'"
            :disabled="!organization.workspaceReady"
            >Salvar agora</Button
          >
          <p
            v-if="statusText"
            :role="needsAttention ? 'alert' : undefined"
            class="text-sm"
            :class="needsAttention ? 'text-destructive' : 'text-muted-foreground'"
            data-testid="nota-estado"
          >
            {{ statusText }}
          </p>
        </div>

        <div
          v-if="view.status === 'conflict'"
          class="space-y-2 rounded-md border border-destructive p-3 text-sm"
        >
          <p>
            Esta nota mudou em outro lugar enquanto você editava. Sua versão está preservada neste
            dispositivo e nada foi sobrescrito.
          </p>
          <details v-if="savedNote">
            <summary class="cursor-pointer">Ver a versão salva</summary>
            <pre class="mt-2 whitespace-pre-wrap text-xs">{{ savedNote.body }}</pre>
          </details>
          <div class="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" @click="loadSavedVersion">
              Usar a versão salva
            </Button>
            <Button type="button" variant="outline" size="sm" @click="saveMineAsCopy">
              Salvar minha versão como nota nova
            </Button>
          </div>
        </div>

        <div v-if="view.status === 'failed'" class="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" @click="saveNow">
            Tentar novamente
          </Button>
        </div>

        <div v-if="view.status === 'trashed'" class="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" @click="saveMineAsCopy">
            Salvar como nota nova
          </Button>
        </div>
      </form>

      <div v-show="!ui.focusMode" class="space-y-4">
        <NoteLinks
          :note-id="view.id"
          :body="form.body"
          :notes="organization.notes"
          @open="followLink"
        />

        <NoteExport :fields="fieldsFromForm()" />

        <NoteHistory
          v-if="editingExisting && view.id"
          :key="view.id"
          :note-id="view.id"
          :uid="auth.user?.uid ?? ''"
          :time-zone="preferences.prefs.timeZone || env.defaultTimeZone"
          :can-restore="spaces.activeSpace?.role !== 'viewer'"
          :busy="restoreBusy || view.status === 'conflict' || view.status === 'trashed'"
          :revision="historyRevision"
          @restore="restoreVersion"
        />
      </div>
    </section>
  </div>
</template>
