<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
  TextLayer as TextLayerType,
} from 'pdfjs-dist'
import type * as PdfJs from 'pdfjs-dist'
import type { Attachment } from '@lifeos/contracts'
import { readAttachment } from '@/core/attachments/attachments.repo'
import { pageText, piecesOf, type PageText } from '@/core/attachments/pdf-text'
import { usePdfAnnotations } from '@/core/attachments/usePdfAnnotations'
import { findInText, type TextRange } from '@/core/notes/note-find'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { subsectionClass } from '@/shared/ui/section.variants'
import PdfAnnotations from './PdfAnnotations.vue'

/**
 * Leitor de PDF (ADR-076, ADR-116): uma página por vez, com o texto selecionável sobre a imagem,
 * busca no arquivo inteiro e anotações privadas. O pdf.js (Apache-2.0) carrega só quando alguém abre
 * um PDF. Links, formulários e ações do arquivo não são montados, então nada dele é executado.
 */
const props = defineProps<{ attachment: Attachment }>()
const emit = defineEmits<{ close: [] }>()

type Kind = 'note' | 'match' | 'current'
interface Box {
  kind: Kind
  style: Record<string, string>
}

const outer = useTemplateRef<HTMLElement>('outer')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const layer = useTemplateRef<HTMLElement>('layer')
const status = ref<'loading' | 'ready' | 'failed'>('loading')
const page = ref(1)
const pages = ref(0)
let pdfjs: typeof PdfJs | null = null
let task: PDFDocumentLoadingTask | null = null
let doc: PDFDocumentProxy | null = null
let renderTask: RenderTask | null = null
let layerTask: TextLayerType | null = null
let renderRun = 0
let renderedWidth = 0
let closed = false

async function readText(document: PDFDocumentProxy, number: number) {
  const content = await (await document.getPage(number)).getTextContent()
  return { content, ...pageText(content.items.filter((item) => 'str' in item)) }
}
const texts = new Map<number, ReturnType<typeof readText>>()
function textOf(document: PDFDocumentProxy, number: number): ReturnType<typeof readText> {
  let text = texts.get(number)
  if (!text) {
    text = readText(document, number)
    texts.set(number, text)
    text.catch(() => texts.delete(number))
  }
  return text
}

/** Página com a camada de texto pronta. Nula enquanto outra página é montada. */
const shown = shallowRef<(PageText & { page: number; divs: HTMLElement[] }) | null>(null)

async function render(): Promise<void> {
  const element = canvas.value
  const container = layer.value
  if (!doc || !pdfjs || !element || !container || !outer.value) return
  const run = ++renderRun
  const stale = () => closed || run !== renderRun
  const target = page.value
  renderTask?.cancel()
  layerTask?.cancel()
  shown.value = null
  try {
    const current = await doc.getPage(target)
    if (stale()) return
    const base = current.getViewport({ scale: 1 })
    renderedWidth = outer.value.clientWidth
    // Dois pixels a menos: a borda da página.
    const width = Math.min(800, (renderedWidth || 800) - 2)
    const viewport = current.getViewport({ scale: width / base.width })
    element.width = viewport.width
    element.height = viewport.height
    container.replaceChildren()
    container.style.setProperty(
      '--total-scale-factor',
      String(viewport.scale * (current.userUnit || 1)),
    )
    renderTask = current.render({ canvas: element, viewport })
    // Trocar de página cancela a renderização anterior: não é erro.
    renderTask.promise.catch(() => undefined)
    const { content, text, spans } = await textOf(doc, target)
    if (stale()) return
    layerTask = new pdfjs.TextLayer({ textContentSource: content, container, viewport })
    const { textDivs } = layerTask
    await layerTask.render()
    if (!stale()) shown.value = { page: target, text, spans, divs: textDivs }
  } catch {
    // Sem a camada de texto, a imagem da página continua legível.
  }
}

async function load(): Promise<void> {
  try {
    pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (
      await import('pdfjs-dist/build/pdf.worker.mjs?url')
    ).default
    const blob = await readAttachment(props.attachment.path, props.attachment.contentType)
    const data = new Uint8Array(await blob.arrayBuffer())
    if (closed) return
    task = pdfjs.getDocument({ data })
    doc = await task.promise
    if (closed) return
    pages.value = doc.numPages
    status.value = 'ready'
    await nextTick()
    await render()
  } catch {
    if (!closed) status.value = 'failed'
  }
}

/** Trecho escolhido para a próxima anotação. Continua valendo quando a seleção do navegador some. */
const selected = ref<(TextRange & { quote: string }) | null>(null)

function show(target: number): void {
  const next = Math.min(pages.value, Math.max(1, target))
  if (next === page.value) return
  page.value = next
  selected.value = null
  void render()
}

/** A lista de anotações fica abaixo da página: sem rolar, a troca passaria despercebida. */
function openFromList(target: number): void {
  show(target)
  // No quadro seguinte: a folha rola até o botão que recebeu o foco e desfaria esta rolagem.
  requestAnimationFrame(() => outer.value?.scrollIntoView({ block: 'center' }))
}

// ---------- Busca ----------

const searchId = useId()
const query = ref('')
const searched = ref('')
const searching = ref(false)
const hasText = ref(true)
const searchFailed = ref(false)
const matches = ref<(TextRange & { page: number })[]>([])
const matchIndex = ref(0)
const match = computed(() => matches.value[matchIndex.value] ?? null)
let searchRun = 0

function clearSearch(): void {
  searchRun += 1
  searching.value = false
  searchFailed.value = false
  searched.value = ''
  matches.value = []
}
watch(query, (text) => {
  if (text.trim() === '') clearSearch()
})

function step(delta: number): void {
  const total = matches.value.length
  if (!total) return
  matchIndex.value = (matchIndex.value + delta + total) % total
  if (match.value) show(match.value.page)
}

/** Lê o texto de todas as páginas na primeira busca. Repetir a mesma busca vai para o próximo. */
async function search(): Promise<void> {
  const wanted = query.value.trim()
  if (!doc || !wanted) return
  if (wanted === searched.value) return step(1)
  clearSearch()
  const run = searchRun
  searching.value = true
  try {
    const found: (TextRange & { page: number })[] = []
    let readable = false
    for (let number = 1; number <= pages.value; number += 1) {
      const { text } = await textOf(doc, number)
      if (closed || run !== searchRun) return
      if (text.trim()) readable = true
      for (const range of findInText(text, wanted)) found.push({ ...range, page: number })
    }
    hasText.value = readable
    searched.value = wanted
    matches.value = found
    // Começa pela página aberta, como a busca do navegador.
    matchIndex.value = Math.max(
      0,
      found.findIndex((entry) => entry.page >= page.value),
    )
    if (match.value) show(match.value.page)
  } catch {
    if (run === searchRun) searchFailed.value = true
  } finally {
    if (run === searchRun) searching.value = false
  }
}

const searchText = computed(() => {
  if (searching.value) return 'Buscando...'
  if (searchFailed.value) return 'Não foi possível buscar neste PDF agora.'
  if (!searched.value) return ''
  if (!hasText.value) return 'Este PDF não tem texto para buscar. Pode ser uma digitalização.'
  if (!match.value) return `Nada encontrado para "${searched.value}".`
  return `Resultado ${matchIndex.value + 1} de ${matches.value.length}, na página ${match.value.page}`
})

/** Destacar pelo teclado: selecionar texto numa página exige mouse ou toque. */
function selectMatch(): void {
  const current = match.value
  if (!current || shown.value?.page !== current.page) return
  const quote = shown.value.text.slice(current.from, current.to)
  selected.value = { from: current.from, to: current.to, quote }
}

// ---------- Seleção e destaques ----------

function onSelectionChange(): void {
  const selection = document.getSelection()
  const container = layer.value
  const current = shown.value
  if (!selection || selection.isCollapsed || !container || !current) return
  const range = selection.getRangeAt(0)
  if (!container.contains(range.startContainer) && !container.contains(range.endContainer)) return
  let from = -1
  let to = -1
  current.divs.forEach((div, index) => {
    const span = current.spans[index]
    if (!span || !range.intersectsNode(div)) return
    if (from === -1) from = span.from + (div.contains(range.startContainer) ? range.startOffset : 0)
    to = div.contains(range.endContainer) ? span.from + range.endOffset : span.to
  })
  const quote = current.text.slice(from, to)
  if (from !== -1 && quote.trim()) selected.value = { from, to, quote }
}
// O texto aparece antes de a camada ficar pronta: aproveita o que já foi selecionado nesse intervalo.
watch(shown, onSelectionChange)

const store = usePdfAnnotations(props.attachment.id)

const boxes = computed<Box[]>(() => {
  const current = shown.value
  const area = layer.value?.parentElement?.getBoundingClientRect()
  if (!current || !area) return []
  const boxesOf = (kind: Kind, range: TextRange): Box[] =>
    piecesOf(current.spans, range).flatMap(({ index, from, to }) => {
      const node = current.divs[index]?.firstChild
      if (!node) return []
      const target = document.createRange()
      target.setStart(node, from)
      target.setEnd(node, to)
      return [...target.getClientRects()].map((rect) => ({
        kind,
        style: {
          left: `${rect.left - area.left - 1}px`,
          top: `${rect.top - area.top - 1}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        },
      }))
    })
  return [
    ...store.annotations.value
      .filter(
        ({ page: at, quote, start, end }) =>
          // Se o texto lido do arquivo mudar, melhor não destacar do que destacar o trecho errado.
          at === current.page && quote !== '' && current.text.slice(start, end) === quote,
      )
      .flatMap(({ start, end }) => boxesOf('note', { from: start, to: end })),
    ...matches.value
      .filter((entry) => entry.page === current.page)
      .flatMap((entry) => boxesOf(entry === match.value ? 'current' : 'match', entry)),
  ]
})

/** Cores fixas: a folha é branca também no tema escuro. */
const BOX_CLASS: Record<Kind, string> = {
  note: 'bg-[rgb(250_204_21/0.4)]',
  match: 'bg-[rgb(56_189_248/0.3)]',
  current: 'bg-[rgb(249_115_22/0.35)] outline-2 outline-[rgb(194_65_12)]',
}

let resize: ResizeObserver | null = null
onMounted(() => {
  void load()
  document.addEventListener('selectionchange', onSelectionChange)
  // A folga evita refazer a página quando só a barra de rolagem aparece ou some.
  resize = new ResizeObserver(() => {
    if (Math.abs((outer.value?.clientWidth ?? 0) - renderedWidth) > 20) void render()
  })
  if (outer.value) resize.observe(outer.value)
})
onBeforeUnmount(() => {
  closed = true
  document.removeEventListener('selectionchange', onSelectionChange)
  resize?.disconnect()
  renderTask?.cancel()
  layerTask?.cancel()
  void task?.destroy()
})
</script>

<template>
  <section :aria-label="`Leitor de ${attachment.name}`" :class="subsectionClass" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="break-all text-sm font-medium">{{ attachment.name }}</p>
      <Button variant="ghost" size="sm" @click="emit('close')">Fechar leitor</Button>
    </div>
    <p v-if="status === 'loading'" class="text-sm text-muted-foreground">Carregando o PDF...</p>
    <p v-else-if="status === 'failed'" role="alert" class="text-sm text-destructive">
      Não foi possível abrir este PDF agora.
    </p>
    <template v-if="status === 'ready'">
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <Button
          variant="outline"
          size="sm"
          :disabled="page <= 1"
          aria-label="Página anterior"
          @click="show(page - 1)"
          >Anterior</Button
        >
        <p aria-live="polite">Página {{ page }} de {{ pages }}</p>
        <Button
          variant="outline"
          size="sm"
          :disabled="page >= pages"
          aria-label="Próxima página"
          @click="show(page + 1)"
          >Próxima</Button
        >
      </div>
      <!-- Sem <form>: o leitor também abre dentro do formulário do item. -->
      <div role="search" :aria-label="`Buscar em ${attachment.name}`" class="space-y-2 text-sm">
        <label :for="searchId" class="font-medium">Buscar no PDF</label>
        <div class="flex flex-wrap gap-2">
          <input
            :id="searchId"
            v-model="query"
            type="search"
            enterkeyhint="search"
            :class="fieldClass"
            class="min-w-0 max-w-sm flex-1"
            @keydown.enter.prevent="search"
          />
          <Button variant="outline" :busy="searching" :disabled="!query.trim()" @click="search"
            >Buscar</Button
          >
        </div>
        <p role="status">{{ searchText }}</p>
        <div v-if="match" class="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" @click="step(-1)">Resultado anterior</Button>
          <Button variant="outline" size="sm" @click="step(1)">Próximo resultado</Button>
          <Button variant="outline" size="sm" @click="selectMatch">Anotar este resultado</Button>
        </div>
      </div>
    </template>
    <div v-show="status === 'ready'" ref="outer">
      <div class="relative mx-auto w-fit max-w-full overflow-hidden border border-border">
        <canvas
          ref="canvas"
          role="img"
          :aria-label="`${attachment.name}, página ${page} de ${pages}`"
          class="block bg-background"
        />
        <div aria-hidden="true" class="absolute inset-0">
          <span
            v-for="(box, index) in boxes"
            :key="index"
            :data-destaque="box.kind"
            class="absolute"
            :class="BOX_CLASS[box.kind]"
            :style="box.style"
          ></span>
        </div>
        <div ref="layer" data-testid="pdf-texto" class="pdf-text"></div>
      </div>
    </div>
    <PdfAnnotations
      v-if="status === 'ready'"
      :store="store"
      :page="page"
      :selected="selected"
      @clear="selected = null"
      @open="openFromList"
    />
  </section>
</template>

<style scoped>
/* Só o que a camada de texto precisa de pdfjs-dist/web/pdf_viewer.css; o pdf.js define as variáveis. */
.pdf-text {
  --scale-round-x: 1px;
  --scale-round-y: 1px;
  --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
  position: absolute;
  inset: 0;
  overflow: clip;
  line-height: 1;
  letter-spacing: normal;
  word-spacing: normal;
  text-align: initial;
  text-size-adjust: none;
  forced-color-adjust: none;
  transform-origin: 0 0;
}
/* Com movimento reduzido, o CSS global dá uma transição mínima a tudo: o giro da página viraria
   animação, e os destaques seriam medidos na posição antiga. */
.pdf-text,
.pdf-text :deep(*) {
  transition-property: none;
}
.pdf-text :deep(:is(span, br)) {
  position: absolute;
  color: transparent;
  white-space: pre;
  cursor: text;
  user-select: text;
  transform-origin: 0 0;
}
.pdf-text :deep(span:not(.markedContent)) {
  font-size: calc(var(--text-scale-factor) * var(--font-height, 0));
  transform: rotate(var(--rotate, 0deg)) scaleX(var(--scale-x, 1))
    scale(calc(1 / var(--min-font-size)));
}
.pdf-text :deep(.markedContent) {
  display: contents;
}
.pdf-text :deep(::selection) {
  background: rgb(0 90 255 / 30%);
}
.pdf-text[data-main-rotation='90'] {
  transform: rotate(90deg) translateY(-100%);
}
.pdf-text[data-main-rotation='180'] {
  transform: rotate(180deg) translate(-100%, -100%);
}
.pdf-text[data-main-rotation='270'] {
  transform: rotate(270deg) translateX(-100%);
}
</style>
