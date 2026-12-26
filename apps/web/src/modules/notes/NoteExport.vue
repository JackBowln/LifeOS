<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { FileCode, FileText, Printer } from 'lucide-vue-next'
import { noteImageIds } from '@lifeos/contracts'
import { readAttachment } from '@/core/attachments/attachments.repo'
import type { NoteFields } from '@/core/notes/note-draft'
import { noteHtml, noteMarkdown } from '@/core/notes/note-export'
import { noteImageFile } from '@/core/notes/note-safety'
import { fileSlug } from '@/core/organization/collection-io'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { downloadFile } from '@/shared/lib/download'
import Button from '@/shared/ui/Button.vue'

/** Exporta o texto que está na tela, salvo ou não (ADR-107). */
const props = defineProps<{ fields: NoteFields }>()

const organization = useOrganizationStore()
const busy = ref(false)
const message = ref<string | null>(null)
const title = computed(() => props.fields.title.trim() || 'Nota sem título')
const empty = computed(() => !props.fields.title.trim() && !props.fields.body.trim())

async function readImage(url: string): Promise<string | null> {
  const file = noteImageFile(url, organization.currentWorkspaceId())
  if (!file) return null
  try {
    const blob = await readAttachment(file.path, file.type)
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/** Página pronta da nota. Avisa quando alguma imagem ficou de fora. */
async function buildPage(): Promise<string> {
  const { html, missingImages } = await noteHtml({ ...props.fields, title: title.value }, readImage)
  if (missingImages) message.value = 'Algumas imagens não puderam ser lidas e ficaram de fora.'
  return html
}

async function run(job: () => void | Promise<void>): Promise<void> {
  busy.value = true
  message.value = null
  try {
    await job()
  } catch {
    message.value = 'Não foi possível exportar a nota agora.'
  } finally {
    busy.value = false
  }
}

const exportMarkdown = () =>
  run(() => {
    const content = noteMarkdown({ ...props.fields, title: title.value })
    downloadFile(`${fileSlug(title.value)}.md`, content, 'text/markdown;charset=utf-8')
    if (noteImageIds(props.fields.body).length)
      message.value =
        'As imagens enviadas não vão no Markdown. Para levá-las junto, use HTML ou PDF.'
  })

const exportHtml = () =>
  run(async () =>
    downloadFile(`${fileSlug(title.value)}.html`, await buildPage(), 'text/html;charset=utf-8'),
  )

let frame: HTMLIFrameElement | null = null

/** O próprio navegador gera o PDF, pela janela de impressão. */
const exportPdf = () =>
  run(async () => {
    const html = await buildPage()
    frame?.remove()
    const next = document.createElement('iframe')
    frame = next
    next.title = 'Impressão da nota'
    next.setAttribute('aria-hidden', 'true')
    next.tabIndex = -1
    next.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden'
    next.srcdoc = html
    await new Promise((resolve) => {
      next.onload = resolve
      document.body.append(next)
    })
    next.contentWindow?.focus()
    next.contentWindow?.print()
  })

// Só ao sair: no celular a impressão continua depois que print() volta.
onBeforeUnmount(() => frame?.remove())
</script>

<template>
  <section id="nota-exportar-secao" aria-labelledby="nota-exportar" class="space-y-2">
    <h3 id="nota-exportar" class="text-sm font-semibold">Exportar</h3>
    <div class="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" :disabled="busy || empty" @click="exportMarkdown">
        <FileText class="size-4" aria-hidden="true" />Baixar Markdown
      </Button>
      <Button variant="outline" size="sm" :disabled="busy || empty" @click="exportHtml">
        <FileCode class="size-4" aria-hidden="true" />Baixar HTML
      </Button>
      <Button variant="outline" size="sm" :disabled="busy || empty" @click="exportPdf">
        <Printer class="size-4" aria-hidden="true" />Gerar PDF
      </Button>
    </div>
    <p class="text-xs text-muted-foreground">
      Para o PDF, escolha "Salvar como PDF" na janela de impressão.
    </p>
    <p v-if="message" role="status" class="text-sm">{{ message }}</p>
  </section>
</template>
