<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef, onMounted } from 'vue'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import type { Attachment } from '@lifeos/contracts'
import { readAttachment } from '@/core/attachments/attachments.repo'
import Button from '@/shared/ui/Button.vue'

/**
 * Leitor de PDF (ADR-076): uma página por vez, com anterior e próxima. O pdf.js (Apache-2.0)
 * carrega só quando alguém abre um PDF. Só desenha a página no canvas: a camada de anotações, links
 * e texto não é montada nesta fase, então ações do arquivo não são executadas. Os bytes vêm com a
 * sessão da pessoa.
 */
const props = defineProps<{ attachment: Attachment }>()
const emit = defineEmits<{ close: [] }>()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const status = ref<'loading' | 'ready' | 'failed'>('loading')
const page = ref(1)
const pages = ref(0)
let task: PDFDocumentLoadingTask | null = null
let doc: PDFDocumentProxy | null = null
let renderTask: RenderTask | null = null
let closed = false

async function render(): Promise<void> {
  const element = canvas.value
  if (!doc || !element) return
  renderTask?.cancel()
  const current = await doc.getPage(page.value)
  if (closed) return
  const base = current.getViewport({ scale: 1 })
  const width = Math.min(800, element.parentElement?.clientWidth || 800)
  const viewport = current.getViewport({ scale: width / base.width })
  element.width = viewport.width
  element.height = viewport.height
  renderTask = current.render({ canvas: element, viewport })
  try {
    await renderTask.promise
  } catch {
    // Trocar de página cancela a renderização anterior: não é erro.
  }
}

async function load(): Promise<void> {
  try {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (
      await import('pdfjs-dist/build/pdf.worker.mjs?url')
    ).default
    const blob = await readAttachment(props.attachment.path, props.attachment.contentType)
    const data = new Uint8Array(await blob.arrayBuffer())
    task = pdfjs.getDocument({ data })
    const loaded = await task.promise
    if (closed) {
      void task.destroy()
      return
    }
    doc = loaded
    pages.value = loaded.numPages
    status.value = 'ready'
    await render()
  } catch {
    if (!closed) status.value = 'failed'
  }
}

function go(delta: number): void {
  page.value = Math.min(pages.value, Math.max(1, page.value + delta))
  void render()
}

onMounted(load)
onBeforeUnmount(() => {
  closed = true
  renderTask?.cancel()
  void task?.destroy()
})
</script>

<template>
  <section
    :aria-label="`Leitor de ${attachment.name}`"
    class="space-y-2 rounded-md border border-border p-3"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="break-all text-sm font-medium">{{ attachment.name }}</p>
      <Button variant="ghost" size="sm" @click="emit('close')">Fechar leitor</Button>
    </div>
    <p v-if="status === 'loading'" class="text-sm text-muted-foreground">Carregando o PDF...</p>
    <p v-else-if="status === 'failed'" role="alert" class="text-sm text-destructive">
      Não foi possível abrir este PDF agora.
    </p>
    <div v-if="status === 'ready'" class="flex flex-wrap items-center gap-2 text-sm">
      <Button
        variant="outline"
        size="sm"
        :disabled="page <= 1"
        aria-label="Página anterior"
        @click="go(-1)"
        >Anterior</Button
      >
      <p aria-live="polite">Página {{ page }} de {{ pages }}</p>
      <Button
        variant="outline"
        size="sm"
        :disabled="page >= pages"
        aria-label="Próxima página"
        @click="go(1)"
        >Próxima</Button
      >
    </div>
    <canvas
      v-show="status === 'ready'"
      ref="canvas"
      role="img"
      :aria-label="`${attachment.name}, página ${page} de ${pages}`"
      class="mx-auto block max-w-full rounded-md border border-border bg-background"
    />
  </section>
</template>
