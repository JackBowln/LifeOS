<script setup lang="ts">
import { ref } from 'vue'
import type { SpaceAuditEntry } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { SpaceApiError, spacesApi } from '@/core/spaces/spaces.api'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass } from '@/shared/ui/section.variants'

/** Auditoria do espaço, só para o dono (ADR-157). Busca quando a pessoa abre. */
const props = defineProps<{ workspaceId: string; roleLabel: (role: string) => string }>()

const ACTION_LABEL: Record<string, string> = {
  'space.personal_created': 'Espaço criado',
  'space.shared_created': 'Espaço criado',
  'space.transferred': 'Propriedade do espaço transferida',
  'space.delete_requested': 'Exclusão do espaço pedida',
  'invite.created': 'Convite criado',
  'invite.accepted': 'Convite aceito',
  'invite.revoked': 'Convite revogado',
  'member.role_changed': 'Papel de uma pessoa alterado',
  'member.removed': 'Pessoa removida',
  'member.left': 'Pessoa saiu do espaço',
  'casa.person_linked': 'Conta vinculada a uma pessoa da Casa',
  'casa.person_unlinked': 'Conta desvinculada de uma pessoa da Casa',
  'casa.link_created': 'Link de lista de compras criado',
  'casa.link_revoked': 'Link de lista de compras desligado',
  'mcp.read': 'Leitura por assistente conectado',
  'mcp.inbox_captured': 'Captura por assistente conectado',
  'assistant.space_allowed': 'Assistente de IA autorizado a ler o espaço',
  'assistant.space_revoked': 'Assistente de IA deixou de ler o espaço',
  'assistant.inbox_captured': 'Captura pelo assistente de IA',
}

const preferences = usePreferencesStore()
const entries = ref<SpaceAuditEntry[]>([])
const next = ref<string | null>(null)
const loading = ref(false)
const loaded = ref(false)
const error = ref<string | null>(null)

async function load(after?: string): Promise<void> {
  if (loading.value) return
  loading.value = true
  error.value = null
  try {
    const page = await spacesApi.listSpaceAudit({
      workspaceId: props.workspaceId,
      ...(after ? { after } : {}),
    })
    entries.value = after ? [...entries.value, ...page.entries] : page.entries
    next.value = page.next
    loaded.value = true
  } catch (cause) {
    error.value =
      cause instanceof SpaceApiError ? cause.message : 'Não foi possível carregar agora.'
  } finally {
    loading.value = false
  }
}

function onToggle(event: Event): void {
  if ((event.target as HTMLDetailsElement).open) void load()
}

function labelOf({ action, role }: SpaceAuditEntry): string {
  const label = ACTION_LABEL[action] ?? 'Outra ação registrada'
  return role ? `${label} (${props.roleLabel(role)})` : label
}

const whenOf = ({ at }: SpaceAuditEntry): string =>
  formatDateTime(at, preferences.prefs.timeZone || env.defaultTimeZone)
</script>

<template>
  <details class="text-sm" @toggle="onToggle">
    <summary class="cursor-pointer py-1 text-muted-foreground">Atividade do espaço</summary>
    <div class="space-y-3 pt-2">
      <p class="text-xs text-muted-foreground">
        Só você, como dono, vê esta lista. Ela mostra acessos e permissões, sem e-mails nem o
        conteúdo dos registros. As perguntas ao assistente de IA do LifeOS não aparecem aqui.
      </p>
      <p v-if="loading && !loaded" class="text-muted-foreground">Carregando…</p>
      <p v-else-if="loaded && !entries.length" class="text-muted-foreground">
        Nenhuma atividade registrada.
      </p>
      <ul v-if="entries.length" :class="ruledListClass" aria-label="Atividade do espaço">
        <li v-for="entry in entries" :key="entry.id" class="py-2">
          <p>{{ labelOf(entry) }}</p>
          <p class="text-xs text-muted-foreground">
            {{ whenOf(entry) }}, por {{ entry.byYou ? 'você' : 'outra pessoa' }}
          </p>
        </li>
      </ul>
      <p v-if="error" role="alert" class="text-destructive">{{ error }}</p>
      <Button v-if="error && !loaded" variant="outline" size="sm" @click="load()">
        Tentar de novo
      </Button>
      <Button v-else-if="next" variant="outline" size="sm" :busy="loading" @click="load(next)">
        Mostrar mais
      </Button>
    </div>
  </details>
</template>
