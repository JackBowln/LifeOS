<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Bold,
  ChevronLeft,
  Code,
  Copy,
  Download,
  Heading2,
  History,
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
import { useOrganizationStore } from '@/core/organization/organization.store'
import { byUpdatedDesc, matchesSearch } from '@/core/organization/organization.logic'
import {
  NoteDraftSession,
  noteName,
  noteSnippet,
  printOf,
  type NoteBase,
  type NoteFields,
  type NoteSnapshot,
  type NoteSyncStatus,
} from '@/core/notes/note-draft'
import { noteClipboard } from '@/core/notes/note-export'
import { notesByTitle, relinkBody, renamedLinks } from '@/core/notes/note-links'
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
import { formatDateTime } from '@/shared/lib/format'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import RecordLinks from '@/core/links/RecordLinks.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import NoteEditor from './NoteEditor.vue'
import NoteExport from './NoteExport.vue'
import NoteHistory from './NoteHistory.vue'
import NoteLinks from './NoteLinks.vue'
import NoteStatus from './NoteStatus.vue'

/**
 * Notas com salvamento automático (docs/PROMPT_EVOLUCAO_LIFEOS.md, seção 1). A regra de gravação fica
 * em core/notes/note-draft; aqui só ligamos o formulário, o relógio e a cópia de recuperação.
 *
 * A nota aberta vive no endereço (`?nota=<id>`, ou `nova`), para o voltar do aparelho fechá-la
 * (ADR-136). Fechar só a esconde: o texto, a gravação e o desfazer continuam.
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
const route = useRoute()
const router = useRouter()

const NEW = 'nova'
const ownPath = route.path
/** A nota pedida no endereço. */
const wanted = computed(() => (typeof route.query.nota === 'string' ? route.query.nota : null))

const query = ref('')
const showTrash = ref(false)
const formError = ref<string | null>(null)
const form = reactive({ title: '', tags: '', body: '' })
const NO_FIELDS: NoteFields = { title: '', tags: [], body: '' }
const NO_NOTE: NoteSnapshot = {
  id: null,
  version: null,
  fields: NO_FIELDS,
  status: 'empty',
  savedAt: null,
}
const view = ref<NoteSnapshot>(NO_NOTE)
/** Há uma nota carregada no formulário, mesmo escondida. */
const hasSession = ref(false)
/** O formulário só aparece com a nota pedida dentro: antes disso, o que fosse digitado se perderia. */
const editorReady = computed(
  () => hasSession.value && (wanted.value === NEW || wanted.value === view.value.id),
)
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

const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)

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
  linkedAs.set(next, base.synced ? base.fields.title : '')
  hasSession.value = true
  view.value = next.snapshot()
}

/** Título pelo qual as outras notas citam a nota de cada sessão. */
const linkedAs = new WeakMap<NoteDraftSession, string>()
/** Trocas de título que não chegaram a todas as notas, com o título que ficou nos links. */
const brokenLinks = ref<{ id: string; from: string; count: number }[]>([])

/**
 * Depois de renomear, os links das outras notas passam para o título novo (ADR-173). Cada nota é
 * gravada sobre a versão lida: se mudou em outro lugar, não é sobrescrita e fica para tentar de novo.
 * shortcut: recarregar a página com o cursor ainda no título perde a troca; guardar o título antigo na
 * nota se isso acontecer na prática.
 */
async function followRename(target: NoteDraftSession): Promise<void> {
  await target.flush()
  const { id, status, fields } = target.snapshot()
  const from = linkedAs.get(target) ?? ''
  if (!id || status !== 'saved' || fields.title === from) return
  if (await relink(id, from, fields.title)) linkedAs.set(target, fields.title)
}

/** Falso quando o título novo não serve para link: o antigo continua valendo para a próxima troca. */
async function relink(id: string, from: string, to: string): Promise<boolean> {
  const found = renamedLinks(organization.notes.map(latestOf), id, from, to)
  if (found.blocked) {
    if (found.notes.length)
      feedback.value = `Os links para "${from}" não mudaram: o título novo está vazio, tem colchetes ou é o de outra nota.`
    return false
  }
  let failed = 0
  for (const note of found.notes) if (!(await relinkNote(note, from, to))) failed += 1
  const done = found.notes.length - failed
  if (done)
    feedback.value = `Links atualizados em ${done === 1 ? '1 nota' : `${done} notas`} para o título novo.`
  if (failed) brokenLinks.value.push({ id, from, count: failed })
  return true
}

async function relinkNote(note: Note, from: string, to: string): Promise<boolean> {
  const open = session
  if (open?.snapshot().id === note.id) {
    const fields = { ...fieldsFromForm(), body: relinkBody(form.body, from, to) }
    setForm(fields)
    open.edit(fields)
    await open.flush()
    return open.snapshot().status === 'saved'
  }
  const fields = { ...fieldsOfNote(note), body: relinkBody(note.body, from, to) }
  const outcome = await organization.saveNoteDraft({ id: note.id, version: note.version, fields })
  if (outcome.kind !== 'saved') return false
  savedHere.set(note.id, { version: outcome.version, fields })
  return true
}

function onTitleChange(): void {
  const current = session
  if (current) leaving = leaving.then(() => followRename(current))
}

async function retryLinks(): Promise<void> {
  const pending = brokenLinks.value
  brokenLinks.value = []
  for (const { id, from } of pending) {
    const note = organization.notes.find((entry) => entry.id === id)
    if (note) await relink(id, from, latestOf(note).title)
  }
}

/**
 * Sai da nota atual. A gravação pendente dela continua até o fim; quem abre outra nota espera por ela,
 * para ler a versão já salva e não uma anterior.
 */
let leaving: Promise<void> = Promise.resolve()

function detach(): Promise<void> {
  const previous = session
  session = null
  hasSession.value = false
  // Encadeado: uma saída nova não pode apagar a espera de uma saída anterior ainda em andamento.
  if (previous) leaving = leaving.then(() => followRename(previous))
  return leaving
}

function newNote(): void {
  void detach()
  setForm(NO_FIELDS)
  formError.value = null
  startSession({ id: null, version: null, fields: NO_FIELDS, synced: true })
  refreshDrafts()
}

/** A nota da lista, ou a que esta tela acabou de gravar, se a lista ainda não chegou a ela. */
function latestOf(note: Note): Note {
  const known = savedHere.get(note.id)
  return known && known.version > note.version
    ? { ...note, ...known.fields, version: known.version }
    : note
}

function loadNote(note: Note): void {
  const latest = latestOf(note)
  const fields = fieldsOfNote(latest)
  setForm(fields)
  formError.value = null
  startSession({ id: note.id, version: latest.version, fields, synced: true })
  refreshDrafts()
}

const editorHeading = ref<HTMLElement | null>(null)
const titleField = ref<HTMLInputElement | null>(null)
/** Parte da nota a mostrar depois de abrir, pedida pelo menu da lista. */
let section: string | null = null

function show(id: string): void {
  feedback.value = ''
  if (id === NEW && wanted.value === NEW) void revealEditor(titleField.value)
  else void router.push({ query: { nota: id } })
}

function showSection(note: Note, id: string): void {
  section = id
  if (editorReady.value && wanted.value === note.id) void revealEditor()
  else show(note.id)
}

/** Volta à entrada anterior quando ela é a lista, para a rolagem voltar junto. */
function closeNote(): void {
  if (window.history.state?.back === route.path) router.back()
  else void router.replace({ query: {} })
}

/** No celular a nota toma o lugar da lista: começa do topo e recebe o foco. */
async function revealEditor(field: HTMLElement | null = editorHeading.value): Promise<void> {
  const target = section
  section = null
  await nextTick()
  if (!window.matchMedia('(min-width: 1024px)').matches) window.scrollTo({ top: 0 })
  const part = target ? document.getElementById(target) : null
  if (part instanceof HTMLDetailsElement) part.open = true
  part?.scrollIntoView({ block: 'center' })
  ;(part?.querySelector<HTMLElement>('summary, button') ?? field)?.focus()
}

/** O texto da tela está mais velho que a conta, sem nada a gravar aqui. */
function isStale(id: string): boolean {
  const note = organization.notes.find((entry) => entry.id === id)
  const { status, version } = view.value
  if (status === 'trashed') return true
  return status === 'saved' && !!note && version !== null && note.version > version
}

async function openWanted(id: string): Promise<void> {
  if (hasSession.value && view.value.id === id && !isStale(id)) return revealEditor()
  await detach()
  // Outra nota pode ter sido pedida enquanto a anterior terminava de gravar.
  if (wanted.value !== id) return
  const note = organization.notes.find((entry) => entry.id === id && entry.state === 'active')
  const draft = drafts.value.find((entry) => entry.key === id && entry.isNew)
  if (note) loadNote(note)
  else if (draft) await restoreDraft(draft)
  else {
    clearEditor()
    feedback.value = 'Essa nota não está mais neste espaço.'
    void router.replace({ query: {} })
    return
  }
  await revealEditor()
}

/** Esvazia o formulário sem começar outra nota. */
function clearEditor(): void {
  void detach()
  setForm(NO_FIELDS)
  view.value = NO_NOTE
}

function openLinkedTitle(title: string): void {
  const note = notesByTitle(organization.notes).get(searchKeyOf(title))
  if (note) show(note.id)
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
  const note = organization.notes.find((item) => item.id === draft.key)
  if (!draft.isNew && !note) return
  await detach()
  if (note) {
    loadNote(note)
    setForm(draft.fields)
    session?.edit(draft.fields)
  } else {
    setForm(draft.fields)
    startSession({ id: draft.key, version: null, fields: draft.fields, synced: false })
  }
  refreshDrafts()
  if (wanted.value !== draft.key) show(draft.key)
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
    clearEditor()
    if (wanted.value) closeNote()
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

const noteMenu = (note: Note) => [
  { label: 'Exportar', icon: Download, run: () => showSection(note, 'nota-exportar-secao') },
  { label: 'Versões anteriores', icon: History, run: () => showSection(note, 'nota-historico') },
  {
    label: 'Enviar para a lixeira',
    icon: Trash2,
    destructive: true,
    run: () => changeState(note, 'deleted'),
  },
]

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
  // Quem renomeou em outro lugar já levou os links.
  linkedAs.set(current, remote.title)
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
  if (base.id) void router.replace({ query: { nota: base.id } })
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

/** Copia o que está na tela, salvo ou não (ADR-137). */
async function copyNote(): Promise<void> {
  try {
    const { html, text, skippedImages } = noteClipboard(form)
    const plain = () => navigator.clipboard.writeText(text)
    if (typeof ClipboardItem === 'undefined') await plain()
    else {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })
      await navigator.clipboard.write([item]).catch(plain)
    }
    toast.show({
      text: skippedImages ? 'Nota copiada. As imagens enviadas não foram junto.' : 'Nota copiada.',
    })
  } catch {
    toast.show({ text: 'Não foi possível copiar a nota.', failed: true })
  }
}

let openingMail = false
/**
 * Na mesma aba, para não deixar uma vazia. A página continua aberta, mas o Chrome avisa que ela vai
 * fechar: com texto pendente, a pessoa veria "sair do site?" à toa.
 */
function openMail(href: string): void {
  openingMail = true
  window.open(href, '_self')
  setTimeout(() => (openingMail = false), 500)
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (openingMail) return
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

// A nota nova ganha identificador na primeira letra: o endereço passa a apontar para ela.
watch(
  () => view.value.id,
  (id) => {
    if (id && wanted.value === NEW) void router.replace({ query: { nota: id } })
  },
)

watch(
  [() => route.query.novo, wanted, () => organization.loaded.notes],
  async ([create, id, ready], [, previous]) => {
    // `?novo=1`, do botão + e da busca, é o mesmo que a nota nova.
    if (create) return void router.replace({ query: { nota: NEW } })
    if (id === NEW) {
      if (previous === NEW) return
      newNote()
      return revealEditor(titleField.value)
    }
    if (id) {
      if (!ready) return
      refreshDrafts()
      // A nota já estava na tela: ganhou endereço agora, ou só a lista chegou de novo.
      if ((previous === NEW || previous === id) && editorReady.value) return
      return openWanted(id)
    }
    void session?.flush()
    // O foco esconde a lista: sem nota aberta, a tela ficaria vazia.
    ui.setFocusMode(false)
    if (!previous || route.path !== ownPath) return
    await nextTick()
    document
      .querySelector<HTMLElement>(`[data-nota="${CSS.escape(view.value.id ?? '')}"]`)
      ?.focus({ preventScroll: true })
  },
  { immediate: true },
)

onMounted(() => {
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
  <div class="space-y-6">
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>
    <div v-if="brokenLinks.length" role="alert" class="flex flex-wrap items-center gap-2 text-sm">
      <p v-for="entry in brokenLinks" :key="entry.id + entry.from" class="wrap-anywhere">
        {{ entry.count === 1 ? '1 nota ainda aponta' : `${entry.count} notas ainda apontam` }} para
        "{{ entry.from }}", o título antigo: não deu para gravar agora.
      </p>
      <Button variant="outline" size="sm" @click="retryLinks">Atualizar links</Button>
    </div>
    <section
      v-if="visibleDrafts.length && !ui.focusMode"
      aria-labelledby="notas-rascunhos"
      :class="sectionClass"
      class="space-y-2"
    >
      <h2 id="notas-rascunhos" class="text-sm font-semibold">Rascunhos neste dispositivo</h2>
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

    <div
      class="grid grid-cols-1 items-start gap-6"
      :class="ui.focusMode ? 'mx-auto max-w-3xl' : 'lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]'"
    >
      <section
        v-show="!ui.focusMode"
        aria-labelledby="notas-lista"
        :class="[sectionClass, { 'max-lg:hidden': wanted }]"
        class="space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="notas-lista" :class="sectionTitleClass">
            {{ showTrash ? 'Lixeira de notas' : 'Notas' }} ({{ visible.length }})
          </h2>
          <div class="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
              <Trash2 v-if="!showTrash" class="size-4" aria-hidden="true" />
              {{ showTrash ? 'Ver notas' : 'Ver lixeira' }}
            </Button>
            <Button variant="outline" size="sm" @click="show(NEW)">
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
              : query
                ? 'Nenhuma nota com essa busca.'
                : 'Nenhuma nota ainda. Crie a primeira em Nova nota.'
          }}
        </p>
        <ul v-else :class="ruledListClass">
          <li
            v-for="note in visible"
            :key="note.id"
            class="relative flex items-start justify-between gap-2 px-3 py-2.5"
            :class="wanted === note.id ? 'bg-accent text-accent-foreground' : ''"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium" :title="noteName(note)">
                <button
                  v-if="!showTrash"
                  type="button"
                  class="max-w-full truncate text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
                  :data-nota="note.id"
                  :aria-label="`Abrir nota ${noteName(note)}`"
                  :aria-current="wanted === note.id ? 'true' : undefined"
                  :disabled="!organization.workspaceReady"
                  @click="show(note.id)"
                >
                  {{ noteName(note) }}
                </button>
                <template v-else>{{ noteName(note) }}</template>
              </p>
              <p
                v-if="noteSnippet(note)"
                class="truncate text-sm"
                :class="wanted === note.id ? '' : 'text-muted-foreground'"
              >
                {{ noteSnippet(note) }}
              </p>
              <p
                class="truncate text-xs"
                :class="wanted === note.id ? '' : 'text-muted-foreground'"
              >
                {{ formatDateTime(note.updatedAt, timeZone) }}
                <span v-if="note.tags.length" class="ml-2">{{
                  note.tags.map((tag) => `#${tag}`).join(' ')
                }}</span>
              </p>
            </div>
            <ActionMenu
              v-if="!showTrash"
              class="relative z-10"
              :label="`Mais ações de ${noteName(note)}`"
              :disabled="organization.isBusy || !organization.workspaceReady"
              :items="noteMenu(note)"
            />
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar nota ${noteName(note)}`"
              :disabled="organization.isBusy || !organization.workspaceReady"
              @click="changeState(note, 'active')"
              ><RotateCcw class="size-4" aria-hidden="true" />Restaurar</Button
            >
          </li>
        </ul>
      </section>

      <section v-if="!wanted" :class="sectionClass" class="max-lg:hidden">
        <div :class="emptyClass">
          <p>Escolha uma nota na lista ou comece outra.</p>
          <Button variant="outline" size="sm" @click="show(NEW)">
            <Plus class="size-4" aria-hidden="true" />Nova nota
          </Button>
        </div>
      </section>
      <Skeleton v-else-if="!editorReady" label="Carregando a nota…" />

      <section
        v-show="editorReady"
        aria-labelledby="notas-editor"
        :class="sectionClass"
        class="space-y-4"
        @keydown="onShortcut"
        @keydown.esc="onEscape"
      >
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="!ui.focusMode"
            variant="ghost"
            size="sm"
            class="-ml-2 lg:hidden"
            aria-label="Voltar para as notas"
            @click="closeNote"
          >
            <ChevronLeft class="size-4" aria-hidden="true" />Notas
          </Button>
          <h2
            id="notas-editor"
            ref="editorHeading"
            tabindex="-1"
            :class="sectionTitleClass"
            class="flex-1 scroll-mt-6"
          >
            <PenLine aria-hidden="true" class="max-lg:hidden" />
            {{ editingExisting ? 'Editar nota' : 'Nova nota' }}
          </h2>
          <Button variant="ghost" size="sm" @click="ui.setFocusMode(!ui.focusMode)">
            <component
              :is="ui.focusMode ? Minimize2 : Maximize2"
              class="size-4"
              aria-hidden="true"
            />
            <span :class="{ 'max-sm:sr-only': !ui.focusMode }">{{
              ui.focusMode ? 'Sair do foco' : 'Modo foco'
            }}</span>
          </Button>
        </div>

        <form class="grid grid-cols-1 gap-3" novalidate @submit.prevent="saveNow">
          <div class="space-y-1">
            <label for="nota-titulo" class="sr-only">Título</label>
            <input
              id="nota-titulo"
              ref="titleField"
              v-model="form.title"
              type="text"
              class="w-full rounded-md bg-transparent py-1 text-2xl font-bold tracking-tight placeholder:text-muted-foreground"
              placeholder="Título"
              maxlength="200"
              @change="onTitleChange"
            />
          </div>
          <details v-show="!ui.focusMode" class="space-y-1 text-sm">
            <summary class="cursor-pointer py-1 text-muted-foreground">
              Etiquetas<template v-if="form.tags.trim()">: {{ form.tags }}</template>
            </summary>
            <label for="nota-etiquetas" class="sr-only">Etiquetas</label>
            <input
              id="nota-etiquetas"
              v-model="form.tags"
              type="text"
              :class="fieldClass"
              placeholder="Separe por vírgula, até 10"
            />
          </details>
          <div class="space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label v-if="mode === 'markdown'" for="nota-corpo" class="text-sm font-medium"
                >Texto (Markdown)</label
              >
              <span v-else id="nota-corpo-rotulo" class="text-sm font-medium">Texto</span>
              <div class="flex flex-wrap items-center gap-1">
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
                <Button
                  variant="ghost"
                  size="sm"
                  :disabled="!form.title.trim() && !form.body.trim()"
                  @click="copyNote"
                >
                  <Copy class="size-4" aria-hidden="true" />Copiar nota
                </Button>
              </div>
            </div>
            <NoteEditor
              v-if="mode === 'visual'"
              :key="loadedText"
              v-model="form.body"
              input-id="nota-corpo"
              labelledby="nota-corpo-rotulo"
              @open-link="openLinkedTitle"
              @open-mail="openMail"
              ><NoteStatus :text="statusText" :attention="needsAttention"
            /></NoteEditor>
            <template v-else
              ><NoteStatus :text="statusText" :attention="needsAttention" />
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

          <Button
            type="submit"
            class="justify-self-start"
            :busy="organization.isBusy || view.status === 'saving'"
            :disabled="!organization.workspaceReady"
            >Salvar agora</Button
          >
        </form>

        <div v-show="!ui.focusMode" class="space-y-4">
          <NoteLinks
            :note-id="view.id"
            :body="form.body"
            :notes="organization.notes"
            @open="(note) => show(note.id)"
          />

          <RecordLinks
            v-if="editingExisting && view.id && view.status !== 'trashed'"
            :key="`vinculos-${view.id}`"
            :record="{ kind: 'notes', id: view.id }"
            :title="form.title || 'esta nota'"
            :can-edit="spaces.activeSpace?.role !== 'viewer'"
          />

          <NoteExport :fields="fieldsFromForm()" />

          <NoteHistory
            v-if="editingExisting && view.id"
            :key="view.id"
            :note-id="view.id"
            :uid="auth.user?.uid ?? ''"
            :time-zone="timeZone"
            :can-restore="spaces.activeSpace?.role !== 'viewer'"
            :busy="restoreBusy || view.status === 'conflict' || view.status === 'trashed'"
            :revision="historyRevision"
            @restore="restoreVersion"
          />
        </div>
      </section>
    </div>
  </div>
</template>
