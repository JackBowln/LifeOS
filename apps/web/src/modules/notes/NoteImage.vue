<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { parseNoteImageUrl } from '@lifeos/contracts'
import { useAttachmentUrl } from '@/core/attachments/useAttachmentUrl'
import { noteImageFile } from '@/core/notes/note-safety'
import { useOrganizationStore } from '@/core/organization/organization.store'

/**
 * Imagem dentro da nota (ADR-095). `anexo:` é lido do Storage com a sessão da pessoa; http e https
 * vêm do endereço, sem informar de onde. Outros endereços não carregam.
 */
const props = defineProps(nodeViewProps)

const organization = useOrganizationStore()
const src = computed(() => String(props.node.attrs.src ?? ''))
const alt = computed(() => String(props.node.attrs.alt ?? ''))

const { url, failed } = useAttachmentUrl(() =>
  noteImageFile(src.value, organization.currentWorkspaceId()),
)
const shown = computed(() => (/^https?:\/\//i.test(src.value) ? src.value : url.value))
const loading = computed(() => parseNoteImageUrl(src.value) !== null && !failed.value)
</script>

<template>
  <NodeViewWrapper as="span" class="note-image" :data-selected="selected || undefined">
    <img v-if="shown" :src="shown" :alt="alt" referrerpolicy="no-referrer" draggable="false" />
    <span v-else class="note-image-empty">
      {{ loading ? 'Carregando imagem…' : `Imagem indisponível${alt ? `: ${alt}` : ''}` }}
    </span>
  </NodeViewWrapper>
</template>
