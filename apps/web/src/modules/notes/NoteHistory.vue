<script setup lang="ts">
import { ref, watch } from 'vue'
import type { NoteVersion } from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'

/** Versões anteriores de uma nota. Só busca quando a pessoa abre. */
const props = defineProps<{
  noteId: string
  uid: string
  timeZone: string
  canRestore: boolean
  busy: boolean
  /** Muda quando há versão nova para mostrar. */
  revision: number
}>()
const emit = defineEmits<{ restore: [version: NoteVersion] }>()

const organization = useOrganizationStore()
const open = ref(false)
const loading = ref(false)
/** Nulo quando não foi possível carregar. */
const versions = ref<NoteVersion[] | null>([])

async function load(): Promise<void> {
  loading.value = true
  versions.value = await organization.loadNoteHistory(props.noteId)
  loading.value = false
}

function onToggle(event: Event): void {
  open.value = (event.target as HTMLDetailsElement).open
  if (open.value) void load()
}
watch(
  () => props.revision,
  () => open.value && void load(),
)
</script>

<template>
  <details id="nota-historico" class="text-sm" @toggle.self="onToggle">
    <summary class="cursor-pointer py-1 text-muted-foreground">Versões anteriores</summary>
    <p v-if="loading && !versions?.length" class="py-2 text-muted-foreground">Carregando…</p>
    <p v-else-if="!versions" role="alert" class="py-2 text-destructive">
      Não foi possível carregar as versões. Feche e abra de novo para tentar.
    </p>
    <p v-else-if="!versions.length" class="py-2 text-muted-foreground">
      Nenhuma versão anterior ainda. O LifeOS guarda uma a cada 10 minutos de edição.
    </p>
    <ul v-else class="divide-y divide-border">
      <li v-for="entry in versions" :key="entry.version" class="py-1">
        <details>
          <summary class="cursor-pointer py-1">
            {{ formatDateTime(entry.updatedAt, timeZone) }}
            <span class="text-muted-foreground">
              {{ entry.updatedBy === uid ? 'por você' : 'por outra pessoa' }}
            </span>
          </summary>
          <div class="space-y-2 rounded-md bg-muted p-3">
            <p class="font-medium wrap-anywhere">{{ entry.title || 'Sem título' }}</p>
            <p v-if="entry.tags.length" class="text-xs text-muted-foreground">
              {{ entry.tags.map((tag) => `#${tag}`).join(' ') }}
            </p>
            <pre
              v-if="entry.body"
              class="font-sans text-sm wrap-anywhere whitespace-pre-wrap"
            ><code class="font-sans">{{ entry.body }}</code></pre>
            <p v-else class="text-muted-foreground">Sem texto.</p>
            <Button
              v-if="canRestore"
              variant="outline"
              size="sm"
              :disabled="busy"
              :aria-label="`Restaurar a versão de ${formatDateTime(entry.updatedAt, timeZone)}`"
              @click="emit('restore', entry)"
            >
              Restaurar esta versão
            </Button>
          </div>
        </details>
      </li>
    </ul>
  </details>
</template>
