<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { AttachmentUsage } from '@lifeos/contracts'
import { cleanupOrphanAttachments, fetchAttachmentUsage } from '@/core/attachments/attachments.api'
import Button from '@/shared/ui/Button.vue'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/**
 * Uso de anexos do espaço e limpeza de arquivos sem item (ADR-077). A limpeza é do servidor: só
 * remove arquivo que nenhum item cita e que tem mais de um dia.
 */
const props = defineProps<{ workspaceId: string; canEdit: boolean }>()

const usage = ref<AttachmentUsage | null>(null)
const loadError = ref<string | null>(null)
const cleaning = ref(false)
const result = ref<string | null>(null)

function gigabytes(bytes: number): string {
  return (bytes / 1024 ** 3).toFixed(2).replace('.', ',')
}

function megabytes(bytes: number): string {
  return (bytes / 1024 ** 2).toFixed(1).replace('.', ',')
}

async function load(): Promise<void> {
  loadError.value = null
  try {
    usage.value = await fetchAttachmentUsage(props.workspaceId)
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'Não foi possível conferir agora.'
  }
}

async function cleanup(): Promise<void> {
  cleaning.value = true
  result.value = null
  try {
    const outcome = await cleanupOrphanAttachments(props.workspaceId)
    result.value =
      outcome.removed === 0
        ? 'Nenhum anexo sem item para remover.'
        : `${outcome.removed} ${outcome.removed === 1 ? 'anexo sem item removido' : 'anexos sem item removidos'}.`
    await load()
  } catch (error) {
    result.value = error instanceof Error ? error.message : 'Não foi possível limpar agora.'
  } finally {
    cleaning.value = false
  }
}

onMounted(load)
</script>

<template>
  <section aria-labelledby="armazenamento" :class="sectionClass" class="space-y-3">
    <h2 id="armazenamento" :class="sectionTitleClass">Armazenamento de arquivos</h2>
    <p v-if="usage" class="text-sm">
      Anexos neste espaço: {{ megabytes(usage.usedBytes) }} MB de
      {{ gigabytes(usage.limitBytes) }} GB.
    </p>
    <p v-else-if="loadError" role="alert" class="text-sm text-destructive">{{ loadError }}</p>
    <p v-else class="text-sm text-muted-foreground">Conferindo o espaço...</p>

    <div v-if="canEdit" class="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" :disabled="cleaning" @click="cleanup"
        >Limpar anexos sem item</Button
      >
      <p class="text-xs text-muted-foreground">
        Remove arquivos que nenhum item usa e que têm mais de um dia.
      </p>
    </div>
    <p v-if="result" role="status" aria-live="polite" class="text-sm">{{ result }}</p>
  </section>
</template>
