<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { IntegrationStatus } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import {
  CONNECTION_LABEL,
  connectionProblem,
  type ConnectionProvider,
} from '@/core/integrations/connection.logic'
import {
  IntegrationApiError,
  disconnectIntegration,
  readIntegrationStatus,
  startIntegrationAuth,
} from '@/core/integrations/integrations.api'
import { useGitHubStore } from '@/core/github/github.store'
import { useGmailStore } from '@/core/gmail/gmail.store'
import { useMusicStore } from '@/core/music/music.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import { subsectionClass } from '@/shared/ui/section.variants'
import Skeleton from '@/shared/ui/Skeleton.vue'

/**
 * Uma conta externa (ADR-088). O estado vem do Firestore, sem chamar o serviço. O espaço `form`
 * substitui a autorização no site do serviço quando basta informar a conta.
 */
const props = defineProps<{
  provider: ConnectionProvider
  description: string
  /** Lê o serviço agora. O backend grava no status se deu certo. */
  refresh?: () => Promise<unknown>
}>()
const slots = defineSlots<{
  form?(props: { connected: () => Promise<void>; changing: boolean }): unknown
  details?(props: { status: IntegrationStatus }): unknown
  actions?(props: {
    status: IntegrationStatus
    busy: boolean
    authorize: (access: 'read' | 'control') => Promise<void>
  }): unknown
  note?(): unknown
}>()

const preferences = usePreferencesStore()
const music = useMusicStore()
const github = useGitHubStore()
const gmail = useGmailStore()
const label = computed(() => CONNECTION_LABEL[props.provider])
const status = ref<IntegrationStatus | null>(null)
const phase = ref<'loading' | 'ready' | 'failed'>('loading')
const busy = ref<'authorize' | 'refresh' | 'disconnect' | null>(null)
const actionError = ref<string | null>(null)
const feedback = ref('')
const confirming = ref(false)
const changing = ref(false)

const problem = computed(() => (status.value ? connectionProblem(status.value) : null))
const badge = computed(() => {
  if (!status.value) return { text: 'Não conectada', tone: 'bg-muted text-foreground' }
  if (problem.value) {
    return { text: 'Precisa de atenção', tone: 'bg-destructive/10 text-destructive' }
  }
  return { text: 'Conectada', tone: 'bg-success/10 text-success' }
})

function when(iso: string): string {
  return formatDateTime(iso, preferences.prefs.timeZone || env.defaultTimeZone)
}

async function load(): Promise<void> {
  try {
    status.value = await readIntegrationStatus(props.provider)
    phase.value = 'ready'
  } catch {
    phase.value = 'failed'
  }
}

async function run(kind: NonNullable<typeof busy.value>, action: () => Promise<void>) {
  busy.value = kind
  actionError.value = null
  feedback.value = ''
  try {
    await action()
  } catch (error) {
    actionError.value =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível concluir agora.'
  } finally {
    busy.value = null
  }
}

/** Leva ao site do serviço. O retorno cai em /integracoes/{provider}/callback. */
function authorize(access: 'read' | 'control' = 'read'): Promise<void> {
  return run('authorize', async () => {
    if (props.provider === 'listenbrainz' || props.provider === 'icloud') return
    window.location.assign(await startIntegrationAuth(props.provider, access))
  })
}

function changeAccount(): void {
  if (slots.form) changing.value = true
  else void authorize()
}

async function refreshNow(): Promise<void> {
  await run('refresh', async () => {
    try {
      await props.refresh?.()
      feedback.value = `${label.value}: leitura concluída.`
    } finally {
      await load()
    }
  })
  // A pendência gravada já explica a falha, com a ação: não repete a mensagem.
  if (problem.value) {
    actionError.value = null
    feedback.value = ''
  }
}

async function disconnect(): Promise<void> {
  confirming.value = false
  await run('disconnect', async () => {
    await disconnectIntegration({ provider: props.provider })
    music.reset()
    github.reset()
    gmail.reset()
    await load()
    feedback.value = `${label.value} desconectado.`
  })
}

async function connected(): Promise<void> {
  changing.value = false
  actionError.value = null
  music.reset()
  await load()
  feedback.value = `${label.value} conectado.`
}

onMounted(load)
</script>

<template>
  <section :aria-labelledby="`${provider}-titulo`" :class="subsectionClass" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 :id="`${provider}-titulo`" class="text-sm font-medium">{{ label }}</h3>
      <span v-if="phase === 'ready'" class="rounded-sm px-2 text-xs" :class="badge.tone">{{
        badge.text
      }}</span>
    </div>
    <p class="text-xs text-muted-foreground">{{ description }}</p>

    <Skeleton v-if="phase === 'loading'" :label="`Carregando ${label}…`" :count="2" />
    <div v-else-if="phase === 'failed'" class="flex flex-wrap items-center gap-2">
      <p role="alert" class="text-sm text-destructive">
        Não foi possível ler o estado desta conta agora.
      </p>
      <Button
        variant="outline"
        size="sm"
        :aria-label="`Tentar de novo: estado do ${label}`"
        @click="load"
        >Tentar de novo</Button
      >
    </div>

    <template v-else-if="status">
      <dl class="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div>
          <dt class="text-xs text-muted-foreground">Conta</dt>
          <dd class="break-words">{{ status.account ?? 'Nome não informado' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">Conectada em</dt>
          <dd>{{ when(status.connectedAt) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">Última atualização</dt>
          <dd>{{ status.lastSuccessAt ? when(status.lastSuccessAt) : 'Nenhuma registrada' }}</dd>
        </div>
      </dl>
      <slot name="details" :status="status" />
      <p v-if="problem" role="alert" class="text-sm text-destructive">
        {{ problem.text }}
        <span v-if="status.lastError" class="block text-xs">
          Falha em {{ when(status.lastError.at) }}.
        </span>
      </p>
      <div class="flex flex-wrap gap-2">
        <Button
          v-if="problem?.action === 'reconnect'"
          size="sm"
          :busy="busy === 'authorize'"
          :disabled="busy !== null"
          @click="changeAccount"
        >
          Reconectar {{ label }}
        </Button>
        <Button
          v-else-if="refresh && problem?.action !== 'change'"
          :variant="problem ? 'default' : 'outline'"
          size="sm"
          :aria-label="`${problem ? 'Tentar de novo' : 'Atualizar'}: ${label}`"
          :busy="busy === 'refresh'"
          :disabled="busy !== null"
          @click="refreshNow"
        >
          {{ problem ? 'Tentar de novo' : 'Atualizar' }}
        </Button>
        <slot name="actions" :status="status" :busy="busy !== null" :authorize="authorize" />
        <Button
          v-if="!changing"
          :variant="problem?.action === 'change' ? 'default' : 'outline'"
          size="sm"
          :aria-label="`Trocar conta do ${label}`"
          :disabled="busy !== null"
          @click="changeAccount"
        >
          Trocar conta
        </Button>
        <Button
          v-if="!confirming"
          variant="outline"
          size="sm"
          :busy="busy === 'disconnect'"
          :disabled="busy !== null"
          @click="confirming = true"
        >
          Desconectar {{ label }}
        </Button>
        <template v-else>
          <Button variant="destructive" size="sm" @click="disconnect">Confirmar desconexão</Button>
          <Button variant="outline" size="sm" @click="confirming = false">Cancelar</Button>
        </template>
      </div>
      <div v-if="changing" class="space-y-2">
        <slot name="form" :connected="connected" :changing="changing" />
        <Button variant="ghost" size="sm" @click="changing = false">Manter a conta atual</Button>
      </div>
      <slot name="note" />
    </template>

    <template v-else>
      <slot name="form" :connected="connected" :changing="changing">
        <Button size="sm" :busy="busy === 'authorize'" @click="authorize()">
          Conectar {{ label }}
        </Button>
      </slot>
    </template>

    <p v-if="actionError" role="alert" class="text-sm text-destructive">{{ actionError }}</p>
    <p role="status" class="text-sm text-muted-foreground empty:hidden">{{ feedback }}</p>
  </section>
</template>
