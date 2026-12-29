<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  CreateMcpAccessInputSchema,
  MCP_ACCESS_DAYS,
  type McpAccessSummary,
  type McpScope,
} from '@lifeos/contracts'
import { functionUrl } from '@/core/firebase/firebase'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { SpaceApiError, spacesApi } from '@/core/spaces/spaces.api'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  subsectionClass,
} from '@/shared/ui/section.variants'

/** Acessos de assistentes de IA pelo servidor MCP (ADR-149). */
const SCOPE_LABEL: Record<McpScope, string> = {
  'tasks:read': 'Ler tarefas',
  'projects:read': 'Ler projetos',
  'inbox:read': 'Ler a caixa de entrada',
  'notes:read': 'Ler notas',
  'inbox:write': 'Criar itens na caixa de entrada',
}
const STATUS_LABEL: Record<McpAccessSummary['status'], string> = {
  active: 'Ativo',
  expired: 'Vencido',
  ended: 'Encerrado junto com as sessões da conta',
}

const spaces = useSpacesStore()
const preferences = usePreferencesStore()
const confirm = useConfirmStore()
const accesses = ref<McpAccessSummary[] | null>(null)
const created = ref<{ id: string; fields: { id: string; label: string; value: string }[] } | null>(
  null,
)
const busy = ref(false)
const error = ref<string | null>(null)
const formError = ref<string | null>(null)
const feedback = ref<string | null>(null)

const name = ref('')
const scopes = ref<McpScope[]>([])
const workspaceIds = ref<string[]>([])
const sheet = useDraftSheet(() => [name.value, scopes.value, workspaceIds.value])

const messageOf = (cause: unknown) =>
  cause instanceof SpaceApiError ? cause.message : 'Não foi possível concluir agora.'
const dateOf = (iso: string) => formatDateTime(iso, preferences.prefs.timeZone)
const spaceNames = computed(() => new Map(spaces.spaces.map((space) => [space.id, space.name])))
const listOf = (access: McpAccessSummary) =>
  access.workspaceIds.map((id) => spaceNames.value.get(id) ?? 'Espaço que você deixou').join(', ')

async function load(): Promise<void> {
  try {
    accesses.value = await spacesApi.listMcpAccess()
    error.value = null
  } catch (cause) {
    error.value = messageOf(cause)
  }
}
void load()

function write(): void {
  name.value = ''
  scopes.value = []
  workspaceIds.value = []
  formError.value = null
  sheet.show()
}

async function create(): Promise<void> {
  const parsed = CreateMcpAccessInputSchema.safeParse({
    name: name.value,
    scopes: scopes.value,
    workspaceIds: workspaceIds.value,
  })
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Confira os campos.'
    return
  }
  busy.value = true
  formError.value = null
  feedback.value = null
  try {
    const { token, access } = await spacesApi.createMcpAccess(parsed.data)
    const url = functionUrl('mcp')
    created.value = {
      id: access.id,
      fields: [
        { id: 'mcp-token', label: 'Token', value: token },
        { id: 'mcp-endereco', label: 'Endereço do servidor', value: url },
        {
          id: 'mcp-comando',
          label: 'Comando para o Claude Code',
          value: `claude mcp add --transport http --scope user lifeos ${url} --header "Authorization: Bearer ${token}"`,
        },
      ],
    }
    if (accesses.value) accesses.value = [access, ...accesses.value]
    else void load()
    feedback.value = 'Acesso criado. Copie o token agora.'
    sheet.open.value = false
  } catch (cause) {
    formError.value = messageOf(cause)
  } finally {
    busy.value = false
  }
}

async function copy(field: { label: string; value: string }): Promise<void> {
  try {
    await navigator.clipboard.writeText(field.value)
    feedback.value = `${field.label}: copiado.`
  } catch {
    feedback.value = 'Copie manualmente, selecionando o campo.'
  }
}

async function revoke(access: McpAccessSummary): Promise<void> {
  const accepted = await confirm.ask({
    title: `Revogar o acesso ${access.name}?`,
    text: 'O assistente que usa este token para de ler e gravar na hora. Não dá para desfazer: para voltar, crie outro acesso.',
    action: 'Revogar acesso',
    destructive: true,
  })
  if (!accepted) return
  busy.value = true
  error.value = null
  feedback.value = null
  try {
    await spacesApi.revokeMcpAccess(access.id)
    accesses.value = accesses.value?.filter(({ id }) => id !== access.id) ?? null
    if (created.value?.id === access.id) created.value = null
    feedback.value = 'Acesso revogado.'
  } catch (cause) {
    error.value = messageOf(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section aria-labelledby="assistentes" :class="sectionClass" class="space-y-4">
    <div class="space-y-1">
      <h2 id="assistentes" :class="sectionTitleClass">Assistentes de IA</h2>
      <p class="text-sm text-muted-foreground">
        Deixe o Claude consultar o LifeOS pelo protocolo MCP. Cada acesso tem um token, os espaços e
        as permissões que você escolher, e vale por {{ MCP_ACCESS_DAYS }} dias.
      </p>
      <p class="text-sm text-muted-foreground">
        O que o assistente lê sai do LifeOS e vai para a empresa dele. Em espaços compartilhados,
        isso inclui o que outras pessoas escreveram.
      </p>
    </div>

    <Button @click="write">Novo acesso</Button>

    <div v-if="created" class="space-y-3 rounded-md border border-border bg-muted p-4">
      <p class="text-sm font-medium">
        Copie agora: o token só aparece uma vez. Quem o tiver usa este acesso até você revogar.
      </p>
      <div v-for="field in created.fields" :key="field.id" class="space-y-1">
        <label :for="field.id" class="text-sm font-medium">{{ field.label }}</label>
        <div class="flex gap-2">
          <input
            :id="field.id"
            :value="field.value"
            readonly
            autocomplete="off"
            :class="fieldClass"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <Button variant="outline" :aria-label="`Copiar ${field.label}`" @click="copy(field)"
            >Copiar</Button
          >
        </div>
      </div>
      <p class="text-sm text-muted-foreground">
        No claude.ai ou no app do Claude, adicione um conector personalizado com o endereço acima,
        escolha chave de API no cabeçalho Authorization e cole o token.
      </p>
      <Button variant="ghost" size="sm" @click="created = null">Já copiei</Button>
    </div>

    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
    <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>

    <div v-if="accesses" :class="subsectionClass">
      <h3 class="text-sm font-semibold">Acessos</h3>
      <p v-if="accesses.length === 0" class="pt-2 text-sm text-muted-foreground">
        Nenhum acesso criado.
      </p>
      <ul v-else :class="ruledListClass">
        <li
          v-for="access in accesses"
          :key="access.id"
          class="flex flex-wrap items-start justify-between gap-3 py-3"
        >
          <div class="min-w-0 flex-1 space-y-1 text-sm wrap-anywhere">
            <p class="font-medium">{{ access.name }}</p>
            <p>{{ STATUS_LABEL[access.status] }}</p>
            <p class="text-muted-foreground">
              {{ access.scopes.map((scope) => SCOPE_LABEL[scope]).join(', ') }}. Espaços:
              {{ listOf(access) }}.
            </p>
            <p class="text-muted-foreground">
              Vale até {{ dateOf(access.expiresAt) }}. Último uso:
              {{ access.lastUsedAt ? dateOf(access.lastUsedAt) : 'nunca' }}.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            :disabled="busy"
            :aria-label="`Revogar ${access.name}`"
            @click="revoke(access)"
            >Revogar</Button
          >
        </li>
      </ul>
    </div>
    <Skeleton v-else-if="!error" label="Carregando seus acessos…" />

    <FormSheet
      :open="sheet.open.value"
      title="Novo acesso"
      submit-label="Criar acesso"
      :dirty="sheet.dirty.value"
      :busy="busy"
      :offline="sheet.offline.value"
      :error="formError"
      @dismiss="sheet.dismiss"
      @submit="create"
    >
      <div class="space-y-1">
        <label for="mcp-nome" class="text-sm font-medium">Nome do acesso</label>
        <input
          id="mcp-nome"
          v-model="name"
          type="text"
          maxlength="60"
          autocomplete="off"
          placeholder="Ex.: Claude Code no Mac"
          :class="fieldClass"
        />
      </div>
      <fieldset>
        <legend class="text-sm font-medium">Espaços</legend>
        <label
          v-for="space in spaces.spaces"
          :key="space.id"
          class="flex min-h-11 cursor-pointer items-center gap-3 text-sm wrap-anywhere"
        >
          <input
            v-model="workspaceIds"
            type="checkbox"
            class="size-4 shrink-0 accent-primary"
            :value="space.id"
          />{{ space.name }}
        </label>
      </fieldset>
      <fieldset>
        <legend class="text-sm font-medium">Permissões</legend>
        <label
          v-for="(label, scope) in SCOPE_LABEL"
          :key="scope"
          class="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
        >
          <input
            v-model="scopes"
            type="checkbox"
            class="size-4 shrink-0 accent-primary"
            :value="scope"
          />{{ label }}
        </label>
      </fieldset>
    </FormSheet>
  </section>
</template>
