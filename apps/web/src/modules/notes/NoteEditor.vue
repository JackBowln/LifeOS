<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch, type Component } from 'vue'
import { Extension, type Range } from '@tiptap/core'
import Image from '@tiptap/extension-image'
import type { Node as DocNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { Suggestion } from '@tiptap/suggestion'
import { Editor, EditorContent, VueNodeViewRenderer } from '@tiptap/vue-3'
import {
  Bold,
  ChevronDown,
  ChevronUp,
  Code,
  FileText,
  Italic,
  Link as LinkIcon,
  Redo2,
  Search,
  Strikethrough,
  TableOfContents,
  Undo2,
  X,
} from 'lucide-vue-next'
import { NOTE_BODY_MAX, acceptedContentTypes, noteImageUrl, searchKeyOf } from '@lifeos/contracts'
import { useAttachmentsStore } from '@/core/attachments/attachments.store'
import { NoteDocument, noteExtensions } from '@/core/notes/note-document'
import {
  findInDocument,
  headingsOf,
  type NoteHeading,
  type TextRange,
} from '@/core/notes/note-find'
import { isSafeImage, isSafeLink } from '@/core/notes/note-safety'
import { useUiStore } from '@/core/ui/ui.store'
import { NOTE_LINK, canLinkTo, notesByTitle } from '@/core/notes/note-links'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { useOrganizationStore } from '@/core/organization/organization.store'
import Button from '@/shared/ui/Button.vue'
import { compactFieldClass } from '@/shared/ui/field.variants'
import NoteImage from './NoteImage.vue'
import { NOTE_BLOCKS, findBlocks, type NoteBlock } from './note-blocks'

/**
 * Editor visual da nota (ADR-095). Recebe e devolve Markdown; blocos que a pessoa não mexe voltam
 * como estavam. O texto é lido só na montagem: para abrir outra nota, quem usa troca a `key`.
 */
const props = defineProps<{ inputId: string; labelledby: string }>()
/** Aviso preso junto com a barra. */
defineSlots<{ default?(): unknown }>()
const emit = defineEmits<{ openLink: [title: string]; openMail: [href: string] }>()
const body = defineModel<string>({ required: true })

const id = useId()
const organization = useOrganizationStore()
const uploads = useAttachmentsStore()
const ui = useUiStore()
const message = ref<string | null>(null)

// ---------- Menus do texto: / insere bloco, [[ liga a outra nota ----------
interface MenuItem {
  label: string
  icon: Component
}
interface Menu {
  name: string
  query: string
  items: MenuItem[]
  choose: (index: number) => void
  style: Record<string, string>
}
const MENU_HEIGHT = 256
const MENU_WIDTH = 224
const menu = ref<Menu | null>(null)
const menuIndex = ref(0)
const frame = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)

/**
 * Abaixo do cursor; acima quando não cabe e lá há mais espaço (no celular, o teclado cobre a parte de
 * baixo). Encolhe para não cobrir a barra do editor.
 */
function menuStyle(caret: DOMRect | null | undefined): Record<string, string> {
  const box = frame.value?.getBoundingClientRect()
  if (!caret || !box) return {}
  const visible = window.visualViewport?.height ?? window.innerHeight
  const left = Math.max(0, Math.min(caret.left - box.left, box.width - MENU_WIDTH))
  const below = visible - caret.bottom
  const over = caret.top - (bar.value?.getBoundingClientRect().bottom ?? 0)
  const above = below < MENU_HEIGHT && over > below
  const maxHeight = `${Math.max(96, Math.min(MENU_HEIGHT, (above ? over : below) - 8))}px`
  return above
    ? { maxHeight, left: `${left}px`, bottom: `${box.bottom - caret.top + 4}px` }
    : { maxHeight, left: `${left}px`, top: `${caret.bottom - box.top + 4}px` }
}

function onMenuKey(event: KeyboardEvent): boolean {
  const current = menu.value
  const count = current?.items.length ?? 0
  if (!current || count === 0) return false
  if (event.key === 'ArrowDown') menuIndex.value = (menuIndex.value + 1) % count
  else if (event.key === 'ArrowUp') menuIndex.value = (menuIndex.value + count - 1) % count
  else if (event.key === 'Enter' || event.key === 'Tab') {
    current.choose(menuIndex.value)
  } else return false
  return true
}

/** A lista pode abrir ou rolar sob o ponteiro parado: só o movimento de verdade escolhe. */
function onHover(event: MouseEvent, index: number): void {
  if (event.movementX || event.movementY) menuIndex.value = index
}

function runBlock(block: NoteBlock, range?: Range): void {
  const chain = editor.chain().focus()
  if (range) chain.deleteRange(range)
  if (block.run) block.run(chain).run()
  else {
    chain.run()
    picker.value?.click()
  }
}

/** Desenha as opções que combinam com o que foi digitado depois do sinal. */
function menuRenderer<T extends MenuItem>(name: string, find: (query: string) => T[]) {
  return () => {
    const show = (suggestion: {
      query: string
      command: (item: T) => void
      clientRect?: (() => DOMRect | null) | null
    }) => {
      // A lista sai daqui, na hora: pela opção `items` ela fica vazia por um instante a cada
      // tecla, e um Enter rápido só quebraria a linha.
      const { query } = suggestion
      const items = find(query)
      if (menu.value?.query !== query) menuIndex.value = 0
      menu.value = {
        name,
        query,
        items,
        choose: (index) => {
          const item = items[index]
          if (item) suggestion.command(item)
        },
        style: menuStyle(suggestion.clientRect?.()),
      }
    }
    return {
      onStart: show,
      onUpdate: show,
      onKeyDown: ({ event }: { event: KeyboardEvent }) => onMenuKey(event),
      onExit: () => (menu.value = null),
    }
  }
}

const SlashMenu = Extension.create({
  name: 'slashMenu',
  addProseMirrorPlugins() {
    return [
      Suggestion<NoteBlock, NoteBlock>({
        editor: this.editor,
        char: '/',
        allow: ({ state }) => !state.selection.$from.parent.type.spec.code,
        command: ({ range, props: block }) => runBlock(block, range),
        render: menuRenderer('Inserir bloco', findBlocks),
      }),
    ]
  },
})

// ---------- Links entre notas ----------
const NOTE_OPTIONS_MAX = 20
const noteLinkKey = new PluginKey<DecorationSet>('noteLinks')

/** Notas para ligar, da mais recente para a mais antiga. Título repetido aparece uma vez. */
function findNotes(query: string): MenuItem[] {
  const wanted = searchKeyOf(query)
  return byUpdatedDesc([...notesByTitle(organization.notes).values()])
    .filter(({ title }) => canLinkTo(title) && searchKeyOf(title).includes(wanted))
    .slice(0, NOTE_OPTIONS_MAX)
    .map(({ title }) => ({ label: title, icon: FileText }))
}

/** Marca `[[nota]]` no texto sem mudar o documento: o Markdown gravado é o que está escrito. */
function linkMarks(doc: DocNode): DecorationSet {
  const marks: Decoration[] = []
  doc.descendants((node, position, parent) => {
    if (!node.isText || parent?.type.spec.code || node.marks.some(({ type }) => type.spec.code))
      return
    for (const match of (node.text ?? '').matchAll(NOTE_LINK)) {
      const from = position + match.index
      const title = match[1]?.trim() ?? ''
      marks.push(
        Decoration.inline(from, from + match[0].length, {
          class: 'note-link',
          title: `Abrir nota ${title}`,
          'data-note': title,
        }),
      )
    }
  })
  return DecorationSet.create(doc, marks)
}

const NoteLinking = Extension.create({
  name: 'noteLinking',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: noteLinkKey,
        state: {
          init: (_, state) => linkMarks(state.doc),
          apply: (transaction, marks) =>
            transaction.docChanged ? linkMarks(transaction.doc) : marks,
        },
        props: {
          decorations: (state) => noteLinkKey.getState(state),
          handleClick: (_view, _position, event) => {
            const target = event.target as Element
            const link = target.closest<HTMLElement>('.note-link')
            if (link?.dataset.note) {
              emit('openLink', link.dataset.note)
              return true
            }
            // O atributo, e não `.href`: link recusado fica vazio, que viraria a própria página.
            const href = target.closest('a')?.getAttribute('href') ?? ''
            if (!isSafeLink(href)) return false
            if (/^mailto:/i.test(href)) emit('openMail', href)
            else window.open(href, '_blank', 'noopener,noreferrer')
            return true
          },
        },
      }),
      Suggestion<MenuItem, MenuItem>({
        editor: this.editor,
        pluginKey: new PluginKey('noteLinkMenu'),
        char: '[[',
        allowSpaces: true,
        allowedPrefixes: null,
        allow: ({ state }) => !state.selection.$from.parent.type.spec.code,
        // Nó de texto: como string, um título com < seria lido como HTML.
        command: ({ range, props: item }) =>
          void editor
            .chain()
            .focus()
            .insertContentAt(range, { type: 'text', text: `[[${item.label}]]` })
            .run(),
        render: menuRenderer('Ligar a uma nota', findNotes),
      }),
    ]
  },
})

// ---------- Busca na nota ----------
interface FindState {
  query: string
  found: TextRange[]
  current: number
  marks: DecorationSet
}
const findKey = new PluginKey<FindState>('noteFind')

function findState(doc: DocNode, query: string, wanted: number): FindState {
  const found = findInDocument(doc, query)
  const current = Math.max(0, Math.min(wanted, found.length - 1))
  const marks = found.map(({ from, to }, index) =>
    Decoration.inline(from, to, {
      class: index === current ? 'note-found note-found-current' : 'note-found',
    }),
  )
  return { query, found, current, marks: DecorationSet.create(doc, marks) }
}

const NoteFind = Extension.create({
  name: 'noteFind',
  addProseMirrorPlugins: () => [
    new Plugin<FindState>({
      key: findKey,
      state: {
        init: (_, state) => findState(state.doc, '', 0),
        apply: (transaction, previous) => {
          const change = transaction.getMeta(findKey) as
            { query?: string; step?: number } | undefined
          if (!change && (!transaction.docChanged || previous.query === '')) return previous
          const { query, current, found } = previous
          if (change?.query !== undefined) return findState(transaction.doc, change.query, 0)
          const total = Math.max(found.length, 1)
          return findState(transaction.doc, query, (current + (change?.step ?? 0) + total) % total)
        },
      },
      props: { decorations: (state) => findKey.getState(state)?.marks },
    }),
  ],
})

// ---------- Documento ----------
/** Recusa a mudança que passa do limite, como o campo de texto faz. Encurtar é sempre aceito. */
const BodyLimit = Extension.create({
  name: 'bodyLimit',
  addProseMirrorPlugins: () => [
    new Plugin({
      filterTransaction: (transaction) => {
        if (!transaction.docChanged) return true
        const { length } = note.toMarkdown(transaction.doc)
        if (length <= NOTE_BODY_MAX || length <= body.value.length) return true
        message.value = `O texto passa do limite de ${NOTE_BODY_MAX} caracteres.`
        return false
      },
    }),
  ],
})

const extensions = noteExtensions(
  Image.extend({ addNodeView: () => VueNodeViewRenderer(NoteImage) }),
)
const note = new NoteDocument(body.value, extensions)
/** Verdadeiro só enquanto o editor trata o aperto do botão do mouse. */
let pressing = false
const editor = new Editor({
  extensions: [...extensions, SlashMenu, NoteLinking, NoteFind, BodyLimit],
  content: note.content,
  editorProps: {
    // O editor consome todo Esc: sem isto, ele não chegaria a quem sai do modo foco.
    handleKeyDown: (_view, event) => {
      if (event.key !== 'Escape' || menu.value || !ui.focusMode) return false
      ui.setFocusMode(false)
      return true
    },
    // O esquema do editor descarta scripts, estilos e endereços recusados; aqui só avisamos a perda.
    transformPastedHTML: (html) => {
      const images = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img')
      if ([...images].some((image) => !isSafeImage(image.getAttribute('src') ?? '')))
        void nextTick(() => {
          message.value =
            'Uma imagem colada não pôde ser incluída. Salve o arquivo e use o botão Imagem.'
        })
      return html
    },
    // O ponto clicado já está à vista. Rolar nessa hora tiraria o texto de baixo do ponteiro, e o
    // clique em um link cairia na barra.
    handleDOMEvents: {
      mousedown: () => {
        pressing = true
        queueMicrotask(() => (pressing = false))
        return false
      },
    },
    handleScrollToSelection: () => pressing,
    // O cursor não pode parar atrás do cabeçalho e da barra fixa.
    scrollMargin: { top: 180, bottom: 90, left: 0, right: 0 },
    scrollThreshold: { top: 180, bottom: 90, left: 0, right: 0 },
    attributes: {
      id: props.inputId,
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-labelledby': props.labelledby,
      'aria-describedby': `${id}-ajuda`,
      class: 'note-doc',
    },
  },
  onSelectionUpdate: () => {
    linkOpen.value = false
  },
  onUpdate: () => {
    message.value = null
    body.value = note.toMarkdown(editor.state.doc)
  },
})
note.attach(editor.state.doc)

watch([menu, menuIndex], ([current, index]) => {
  const dom = editor.view.dom
  if (current?.items.length) {
    dom.setAttribute('aria-controls', `${id}-menu`)
    dom.setAttribute('aria-activedescendant', `${id}-bloco-${index}`)
  } else {
    dom.removeAttribute('aria-controls')
    dom.removeAttribute('aria-activedescendant')
  }
})
watch(
  menuIndex,
  (index) => document.getElementById(`${id}-bloco-${index}`)?.scrollIntoView({ block: 'nearest' }),
  { flush: 'post' },
)

// ---------- Barra ----------
const MARKS = [
  { label: 'Negrito (Ctrl+B)', icon: Bold, name: 'bold' },
  { label: 'Itálico (Ctrl+I)', icon: Italic, name: 'italic' },
  { label: 'Riscado', icon: Strikethrough, name: 'strike' },
  { label: 'Código', icon: Code, name: 'code' },
]
const BAR_BLOCKS = NOTE_BLOCKS.filter(
  (block) => !['Texto', 'Título 1', 'Título 3', 'Linha divisória'].includes(block.label),
)
const TABLE_ACTIONS = [
  { label: 'Linha abaixo', run: () => editor.chain().focus().addRowAfter().run() },
  { label: 'Coluna à direita', run: () => editor.chain().focus().addColumnAfter().run() },
  { label: 'Remover linha', run: () => editor.chain().focus().deleteRow().run() },
  { label: 'Remover coluna', run: () => editor.chain().focus().deleteColumn().run() },
  { label: 'Remover tabela', run: () => editor.chain().focus().deleteTable().run() },
]

// ---------- Link ----------
const linkOpen = ref(false)
const linkUrl = ref('')
const currentLink = computed(() => String(editor.getAttributes('link').href ?? ''))

function toggleLink(): void {
  linkUrl.value = currentLink.value
  linkOpen.value = !linkOpen.value
}

function applyLink(): void {
  const typed = linkUrl.value.trim()
  const href = /^(https?:\/\/|mailto:)/i.test(typed) ? typed : `https://${typed}`
  if (!URL.canParse(href) || /\s/.test(href)) {
    message.value = 'Informe um endereço válido, como https://exemplo.com.'
    return
  }
  const chain = editor.chain().focus().extendMarkRange('link')
  if (editor.state.selection.empty && !currentLink.value)
    chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
  else chain.setLink({ href })
  chain.run()
  message.value = null
  linkOpen.value = false
}

function removeLink(): void {
  editor.chain().focus().extendMarkRange('link').unsetLink().run()
  linkOpen.value = false
}

// ---------- Busca e índice ----------
const panel = ref<'find' | 'index' | null>(null)
const findQuery = ref('')
const findField = ref<HTMLInputElement | null>(null)
const headings = computed(() => (panel.value === 'index' ? headingsOf(editor.state.doc) : []))
const findCount = computed(() => {
  const state = findKey.getState(editor.state)
  if (!state?.query.trim()) return ''
  return state.found.length ? `${state.current + 1} de ${state.found.length}` : '0 de 0'
})

function find(change: { query: string } | { step: number }): void {
  editor.view.dispatch(editor.view.state.tr.setMeta(findKey, change))
  editor.view.dom.querySelector('.note-found-current')?.scrollIntoView({ block: 'center' })
}

async function openFind(): Promise<void> {
  panel.value = 'find'
  await nextTick()
  findField.value?.focus()
  findField.value?.select()
  find({ query: findQuery.value })
}

/** Fecha a busca e deixa o cursor no resultado em que a pessoa parou. */
function closeFind(): void {
  const state = findKey.getState(editor.view.state)
  const match = state?.found[state.current]
  panel.value = null
  find({ query: '' })
  if (match) editor.commands.setTextSelection(match)
  editor.commands.focus(null, { scrollIntoView: false })
}

function toggleIndex(): void {
  if (panel.value === 'find') find({ query: '' })
  panel.value = panel.value === 'index' ? null : 'index'
}

async function goToHeading({ position }: NoteHeading): Promise<void> {
  panel.value = null
  // A barra encolhe ao fechar o índice: rolar antes disso pararia no lugar errado.
  await nextTick()
  editor
    .chain()
    .setTextSelection(position + 1)
    .focus(null, { scrollIntoView: false })
    .run()
  const heading = editor.view.nodeDOM(position)
  if (heading instanceof HTMLElement) heading.scrollIntoView({ block: 'start' })
}

/** Ctrl/⌘+F busca na nota; dentro do campo de busca, volta a ser a busca do navegador. */
function onFindShortcut(event: KeyboardEvent): void {
  if (event.key.toLowerCase() !== 'f' || !(event.metaKey || event.ctrlKey) || event.shiftKey) return
  if (event.altKey || event.target === findField.value) return
  event.preventDefault()
  void openFind()
}

// ---------- Imagem ----------
const picker = ref<HTMLInputElement | null>(null)
const uploadKey = `nota-${id}`
const upload = computed(() => uploads.uploads.find((entry) => entry.fieldKey === uploadKey))

async function pickImage(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const workspaceId = organization.currentWorkspaceId()
  if (!file || !workspaceId) return
  uploads.discardPending(uploadKey)
  message.value = await uploads.add({
    workspaceId,
    fieldKey: uploadKey,
    kind: 'image',
    file,
    count: 0,
    onDone: (image) => {
      // A nota foi fechada durante o envio: o arquivo não tem para onde ir.
      if (editor.isDestroyed) return void uploads.discardFile(image)
      const alt = image.name.replace(/\.[a-z]+$/i, '').replace(/[[\]\\]/g, ' ')
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'image',
          attrs: { src: noteImageUrl(image.id, image.name), alt },
        })
        .run()
    },
  })
}

/** Texto do campo à parte: o editor redesenha sozinho e apagaria o que está sendo digitado. */
const altText = ref('')
watch(
  () => String(editor.getAttributes('image').alt ?? ''),
  (alt) => (altText.value = alt),
)

/** Colchetes e barras fechariam a descrição no Markdown. */
function setAlt(): void {
  const alt = altText.value.replace(/[[\]\\]/g, ' ').trim()
  editor.commands.updateAttributes('image', { alt })
}

onBeforeUnmount(() => {
  uploads.discardPending(uploadKey)
  editor.destroy()
})
</script>

<template>
  <div class="space-y-1" @keydown="onFindShortcut">
    <div
      ref="bar"
      class="sticky z-10 space-y-1 rounded-md bg-muted p-1"
      :class="ui.focusMode ? 'top-0' : 'top-16'"
    >
      <div
        role="toolbar"
        aria-label="Formatação do texto"
        :aria-controls="inputId"
        class="flex gap-1 overflow-x-auto p-0.5 *:shrink-0 sm:flex-wrap sm:gap-0.5"
        @mousedown.prevent
      >
        <Button
          variant="ghost"
          size="icon-sm"
          title="Buscar na nota (Ctrl+F)"
          aria-label="Buscar na nota (Ctrl+F)"
          :aria-expanded="panel === 'find'"
          @click="panel === 'find' ? closeFind() : openFind()"
          ><Search :size="16" aria-hidden="true"
        /></Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Índice"
          aria-label="Índice"
          :aria-expanded="panel === 'index'"
          @click="toggleIndex"
          ><TableOfContents :size="16" aria-hidden="true"
        /></Button>
        <Button
          v-for="mark in MARKS"
          :key="mark.name"
          variant="ghost"
          size="icon-sm"
          :title="mark.label"
          :aria-label="mark.label"
          :aria-pressed="editor.isActive(mark.name)"
          class="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
          @click="editor.chain().focus().toggleMark(mark.name).run()"
          ><component :is="mark.icon" :size="16" aria-hidden="true"
        /></Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Link"
          aria-label="Link"
          :aria-expanded="linkOpen"
          :class="editor.isActive('link') ? 'bg-accent text-accent-foreground' : ''"
          @click="toggleLink"
          ><LinkIcon :size="16" aria-hidden="true"
        /></Button>
        <Button
          v-for="block in BAR_BLOCKS"
          :key="block.label"
          variant="ghost"
          size="icon-sm"
          :title="block.label"
          :aria-label="block.label"
          :aria-pressed="block.run ? editor.isActive(...block.active) : undefined"
          class="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
          @click="runBlock(block)"
          ><component :is="block.icon" :size="16" aria-hidden="true"
        /></Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Desfazer (Ctrl+Z)"
          aria-label="Desfazer (Ctrl+Z)"
          :disabled="!editor.can().undo()"
          @click="editor.chain().focus().undo().run()"
          ><Undo2 :size="16" aria-hidden="true"
        /></Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Refazer (Ctrl+Shift+Z)"
          aria-label="Refazer (Ctrl+Shift+Z)"
          :disabled="!editor.can().redo()"
          @click="editor.chain().focus().redo().run()"
          ><Redo2 :size="16" aria-hidden="true"
        /></Button>
      </div>
      <slot />

      <div
        v-if="panel === 'find'"
        role="search"
        aria-label="Buscar na nota"
        class="flex items-center gap-1.5 text-sm"
        @keydown.esc.prevent="closeFind"
      >
        <label :for="`${id}-busca`" class="sr-only sm:not-sr-only">Buscar</label>
        <input
          :id="`${id}-busca`"
          ref="findField"
          v-model="findQuery"
          type="text"
          enterkeyhint="search"
          autocomplete="off"
          :class="compactFieldClass"
          class="min-w-0 flex-1"
          @input="find({ query: findQuery })"
          @keydown.enter.prevent="find({ step: $event.shiftKey ? -1 : 1 })"
        />
        <span role="status" class="shrink-0 text-muted-foreground">{{ findCount }}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Resultado anterior"
          aria-label="Resultado anterior"
          @click="find({ step: -1 })"
          ><ChevronUp :size="16" aria-hidden="true"
        /></Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Próximo resultado"
          aria-label="Próximo resultado"
          @click="find({ step: 1 })"
          ><ChevronDown :size="16" aria-hidden="true"
        /></Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Fechar busca"
          aria-label="Fechar busca"
          @click="closeFind"
          ><X :size="16" aria-hidden="true"
        /></Button>
      </div>
      <nav
        v-if="panel === 'index'"
        aria-label="Índice da nota"
        class="max-h-60 overflow-y-auto text-sm"
        @keydown.esc.prevent="panel = null"
      >
        <p v-if="!headings.length" class="p-2 text-muted-foreground">
          Os títulos da nota aparecem aqui. Digite / e escolha Título.
        </p>
        <ul v-else>
          <li v-for="heading in headings" :key="heading.position">
            <button
              type="button"
              class="w-full rounded-sm py-1.5 pr-2 text-left wrap-anywhere hover:bg-accent hover:text-accent-foreground pointer-coarse:py-3"
              :style="{ paddingLeft: `${heading.level * 0.75}rem` }"
              @click="goToHeading(heading)"
            >
              {{ heading.text }}
            </button>
          </li>
        </ul>
      </nav>
      <div v-if="linkOpen" class="flex flex-wrap items-center gap-1.5 text-sm">
        <label :for="`${id}-link`">Endereço</label>
        <input
          :id="`${id}-link`"
          v-model="linkUrl"
          type="url"
          autocomplete="off"
          placeholder="https://"
          :class="compactFieldClass"
          class="flex-1 basis-40"
          @keydown.enter.prevent="applyLink"
        />
        <Button variant="outline" size="sm" @click="applyLink">Aplicar</Button>
        <template v-if="currentLink">
          <Button variant="ghost" size="sm" @click="removeLink">Remover link</Button>
          <a
            :href="currentLink"
            target="_blank"
            rel="noopener noreferrer"
            class="underline underline-offset-4"
            >Abrir link</a
          >
        </template>
      </div>
      <div
        v-if="editor.isActive('table')"
        role="group"
        aria-label="Tabela"
        class="flex gap-1 overflow-x-auto p-0.5 *:shrink-0 sm:flex-wrap"
        @mousedown.prevent
      >
        <Button
          v-for="action in TABLE_ACTIONS"
          :key="action.label"
          variant="ghost"
          size="sm"
          @click="action.run"
          >{{ action.label }}</Button
        >
      </div>
      <div v-if="editor.isActive('image')" class="flex flex-wrap items-center gap-1.5 text-sm">
        <label :for="`${id}-alt`">Descrição da imagem</label>
        <input
          :id="`${id}-alt`"
          v-model="altText"
          maxlength="200"
          autocomplete="off"
          :class="compactFieldClass"
          class="flex-1 basis-40"
          @change="setAlt"
          @keydown.enter.prevent="setAlt"
        />
      </div>
      <div v-if="upload" class="flex flex-wrap items-center gap-1.5 text-sm">
        <progress
          v-if="upload.status === 'uploading'"
          class="flex-1 accent-primary"
          :value="upload.progress ?? undefined"
          max="100"
          :aria-label="`${upload.progress === null ? 'Preparando' : 'Enviando'} ${upload.name}`"
        />
        <template v-else>
          <p role="alert" class="flex-1 text-destructive">{{ upload.message }}</p>
          <Button variant="outline" size="sm" @click="uploads.retry(upload.id)"
            >Tentar de novo</Button
          >
        </template>
        <span v-if="upload.progress === null" class="text-xs text-muted-foreground"
          >Preparando…</span
        >
        <Button variant="ghost" size="sm" @click="uploads.discardPending(uploadKey)">{{
          upload.status === 'uploading' ? 'Cancelar envio' : 'Descartar'
        }}</Button>
      </div>
    </div>
    <input
      ref="picker"
      type="file"
      class="sr-only"
      tabindex="-1"
      aria-label="Escolher imagem da nota"
      :accept="acceptedContentTypes('image').join(',')"
      @change="pickImage"
    />

    <div ref="frame" class="relative">
      <EditorContent
        :editor="editor"
        class="rounded-md border border-input bg-card dark:bg-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring"
      />
      <p
        v-if="editor.isEmpty"
        aria-hidden="true"
        class="pointer-events-none absolute top-3 left-4 text-base text-muted-foreground"
      >
        Escreva, ou digite / para inserir um bloco
      </p>
      <ul
        v-if="menu?.items.length"
        :id="`${id}-menu`"
        role="listbox"
        tabindex="0"
        :aria-label="menu.name"
        class="absolute z-20 w-56 overflow-y-auto rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-lg"
        :style="menu.style"
      >
        <li
          v-for="(item, index) in menu.items"
          :id="`${id}-bloco-${index}`"
          :key="item.label"
          role="option"
          :aria-selected="index === menuIndex"
          class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 aria-selected:bg-accent aria-selected:text-accent-foreground pointer-coarse:py-3"
          @mousemove="onHover($event, index)"
          @mousedown.prevent
          @click="menu.choose(index)"
        >
          <component :is="item.icon" :size="16" class="shrink-0" aria-hidden="true" />
          <span class="min-w-0 wrap-anywhere">{{ item.label }}</span>
        </li>
      </ul>
    </div>
    <p :id="`${id}-ajuda`" class="text-xs text-muted-foreground">
      Digite / para inserir títulos, listas, tabelas e outros blocos, ou [[ para ligar a outra nota.
    </p>
    <p v-if="message" role="alert" class="text-sm text-destructive">{{ message }}</p>
  </div>
</template>

<style>
/* O conteúdo é criado pelo editor, fora do template: por isso as classes ficam aqui. */
.note-doc {
  min-height: 24rem;
  padding: 0.75rem 1rem;
  outline: none;
  overflow-wrap: anywhere;
  line-height: 1.65;
}
.note-doc > * + * {
  margin-top: 0.75rem;
}
.note-doc :is(h1, h2, h3, h4, h5, h6) {
  font-weight: 650;
  line-height: 1.25;
  /* O índice não pode levar o título para trás do cabeçalho e da barra fixa. */
  scroll-margin-top: 5.5rem;
}
.note-doc .note-found {
  background: var(--accent);
  color: var(--accent-foreground);
  box-shadow: 0 0 0 1px var(--input);
}
/* Duas classes: precisa vencer a cor do link, que pode estar no mesmo trecho. */
.note-doc .note-found.note-found-current,
.note-doc .note-found.note-found-current * {
  background: var(--primary);
  color: var(--primary-foreground);
}
.note-doc h1 {
  font-size: 1.5rem;
}
.note-doc h2 {
  font-size: 1.25rem;
}
.note-doc h3 {
  font-size: 1.1rem;
}
.note-doc > * + :is(h1, h2, h3) {
  margin-top: 1.5rem;
}
.note-doc :is(ul, ol) {
  padding-left: 1.5rem;
}
.note-doc ul {
  list-style: disc;
}
.note-doc ol {
  list-style: decimal;
}
.note-doc li + li {
  margin-top: 0.25rem;
}
.note-doc ul[data-type='taskList'] {
  list-style: none;
  padding-left: 0;
}
.note-doc ul[data-type='taskList'] li {
  display: flex;
  gap: 0.5rem;
}
.note-doc ul[data-type='taskList'] li > label {
  flex: none;
  min-width: 1.5rem;
}
.note-doc ul[data-type='taskList'] li > div {
  flex: 1;
  min-width: 0;
}
.note-doc ul[data-type='taskList'] input {
  /* Alvo mínimo de toque da WCAG 2.2: 24 px. */
  width: 1.5rem;
  height: 1.5rem;
  vertical-align: top;
  accent-color: var(--primary);
}
.note-doc ul[data-type='taskList'] li[data-checked='true'] > div > p {
  color: var(--muted-foreground);
  text-decoration: line-through;
}
.note-doc blockquote {
  border-left: 3px solid var(--input);
  padding-left: 1rem;
  color: var(--muted-foreground);
}
.note-doc :is(a, .note-link) {
  cursor: pointer;
  /* Alvo de toque de 24 px, sem mudar a altura da linha. */
  padding-block: 0.25rem;
}
.note-doc :is(a, .note-link) {
  color: var(--primary);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.note-doc :is(code, pre) {
  border-radius: var(--radius-sm);
  background: var(--muted);
  font-family: ui-monospace, monospace;
  font-size: 0.875em;
}
.note-doc code {
  padding: 0.1em 0.3em;
}
.note-doc pre {
  padding: 0.75rem;
  overflow-x: auto;
  overflow-wrap: normal;
  white-space: pre;
}
.note-doc pre code {
  padding: 0;
  font-size: 1em;
}
.note-doc pre[data-markdown] {
  border: 1px dashed var(--input);
  background: transparent;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.note-doc pre[data-markdown]::before {
  content: 'Markdown';
  display: block;
  color: var(--muted-foreground);
  font-family: var(--font-sans);
}
.note-doc .tableWrapper {
  overflow-x: auto;
}
.note-doc table {
  border-collapse: collapse;
}
.note-doc :is(th, td) {
  position: relative;
  min-width: 6rem;
  border: 1px solid var(--border);
  padding: 0.375rem 0.625rem;
  text-align: left;
  vertical-align: top;
}
.note-doc th {
  background: var(--muted);
  font-weight: 600;
}
.note-doc .selectedCell {
  background: var(--accent);
}
.note-doc hr {
  border-color: var(--input);
}
.note-doc hr.ProseMirror-selectednode,
.note-image[data-selected] img,
.note-image[data-selected] .note-image-empty {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}
.note-image img {
  display: inline-block;
  max-width: 100%;
  max-height: 32rem;
  border-radius: var(--radius-md);
}
.note-image-empty {
  display: inline-block;
  border-radius: var(--radius-md);
  background: var(--muted);
  padding: 0.5rem 0.75rem;
  color: var(--muted-foreground);
}
</style>
