<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ASSISTANT_DAILY_QUESTIONS,
  ASSISTANT_QUESTION_MAX,
  ASSISTANT_TURNS_MAX,
  type AssistantOverview,
  type AssistantTurn,
  type MeaningSearchResult,
} from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { isOnline } from '@/core/offline/network'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { SpaceApiError } from '@/core/spaces/spaces.api'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { todayIn } from '@/core/work/work.logic'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import AssistantSettingsPanel from './AssistantSettingsPanel.vue'
import SourceList from './SourceList.vue'
import { assistantApi } from './assistant.api'

/** Chat e busca por significado nos registros da pessoa (ADR-150). */
const preferences = usePreferencesStore()
const confirm = useConfirmStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)

const overview = ref<AssistantOverview | null>(null)
const conversationId = ref<string | null>(null)
const turns = ref<AssistantTurn[]>([])
const found = ref<(MeaningSearchResult & { query: string }) | null>(null)
const text = ref('')
/** O que está em andamento: a pergunta fica à vista enquanto a resposta não chega. */
const pending = ref<{ kind: 'ask' | 'search'; text: string } | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const loadError = ref<string | null>(null)
const field = useTemplateRef('field')
const latest = useTemplateRef('latest')

const messageOf = (cause: unknown) =>
  cause instanceof SpaceApiError ? cause.message : 'Não foi possível concluir agora.'

const limit = computed(() => {
  const usage = overview.value?.usage
  if (usage?.monthReached)
    return 'O assistente atingiu o limite de gasto do mês para todo o app. Ele volta no mês que vem.'
  if ((usage?.questionsToday ?? 0) >= ASSISTANT_DAILY_QUESTIONS)
    return `Você já usou as ${ASSISTANT_DAILY_QUESTIONS} perguntas de hoje. Volte amanhã.`
  return null
})
const full = computed(() => turns.value.length >= ASSISTANT_TURNS_MAX)
const blocked = computed(() => Boolean(limit.value) || !isOnline.value || !text.value.trim())

async function load(): Promise<void> {
  try {
    overview.value = await assistantApi.overview()
    loadError.value = null
  } catch (cause) {
    loadError.value = messageOf(cause)
  }
}
void load()

async function send(kind: 'ask' | 'search'): Promise<void> {
  if (pending.value || blocked.value || (kind === 'ask' && full.value)) return
  const question = text.value.trim()
  const startedIn = conversationId.value
  pending.value = { kind, text: question }
  error.value = null
  found.value = null
  try {
    if (kind === 'search') {
      found.value = { ...(await assistantApi.searchByMeaning(question)), query: question }
    } else {
      const reply = await assistantApi.ask({
        conversationId: startedIn,
        question,
        today: todayIn(timeZone.value),
      })
      conversationId.value = reply.conversationId
      turns.value = [...turns.value, reply.turn]
    }
    text.value = ''
    await nextTick()
    latest.value?.at(-1)?.scrollIntoView({ block: 'nearest' })
  } catch (cause) {
    error.value = messageOf(cause)
  } finally {
    pending.value = null
    // Uso do dia, conversas e limites mudam a cada pergunta, até quando ela falha.
    void load()
  }
}

/** Com Enter envia e com Shift+Enter quebra a linha. Em texto sendo composto, Enter só confirma. */
function onEnter(event: KeyboardEvent): void {
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  void send('ask')
}

function startNew(): void {
  conversationId.value = null
  turns.value = []
  found.value = null
  error.value = null
  field.value?.focus()
}

async function perform(work: () => Promise<void>): Promise<void> {
  busy.value = true
  error.value = null
  try {
    await work()
  } catch (cause) {
    error.value = messageOf(cause)
  } finally {
    busy.value = false
  }
}

const open = (id: string) =>
  perform(async () => {
    const conversation = await assistantApi.conversation(id)
    conversationId.value = id
    turns.value = conversation.turns
    found.value = null
    await nextTick()
    latest.value?.at(-1)?.scrollIntoView({ block: 'nearest' })
  })

async function remove(conversation: { id: string; title: string } | null): Promise<void> {
  const accepted = await confirm.ask({
    title: conversation ? `Apagar "${conversation.title}"?` : 'Apagar todas as conversas?',
    text: 'As perguntas e respostas são apagadas de vez. Seus registros não mudam.',
    action: conversation ? 'Apagar conversa' : 'Apagar todas',
    destructive: true,
  })
  if (!accepted) return
  await perform(async () => {
    await assistantApi.deleteConversation(conversation?.id ?? null)
    if (!conversation || conversation.id === conversationId.value) startNew()
    await load()
  })
}

const resolve = (turn: AssistantTurn, accept: boolean) =>
  perform(async () => {
    if (!conversationId.value) return
    const resolved = await assistantApi.resolveCapture({
      conversationId: conversationId.value,
      turnId: turn.id,
      accept,
    })
    turns.value = turns.value.map((entry) => (entry.id === resolved.id ? resolved : entry))
  })
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Assistente de IA"
      description="Pergunte sobre seus registros. As respostas mostram de onde vieram, e nada é criado sem você confirmar."
    >
      <template v-if="turns.length" #actions>
        <Button variant="outline" size="sm" :disabled="Boolean(pending)" @click="startNew">
          Nova conversa
        </Button>
      </template>
    </PageHeader>

    <div v-if="loadError" class="flex flex-wrap items-center gap-2">
      <p role="alert" class="text-sm text-destructive">{{ loadError }}</p>
      <Button variant="outline" size="sm" @click="load">Tentar de novo</Button>
    </div>
    <Skeleton v-if="!overview && !loadError" label="Carregando o assistente…" />

    <section v-else-if="overview && !overview.available" :class="[sectionClass, emptyClass]">
      <p>
        O assistente está desativado: falta definir o orçamento no servidor. Nenhum dado é enviado.
      </p>
    </section>

    <template v-else-if="overview">
      <section
        v-if="overview.enabled"
        aria-labelledby="assistente-conversa"
        :class="sectionClass"
        class="space-y-5"
      >
        <h2 id="assistente-conversa" :class="sectionTitleClass">Conversa</h2>

        <ol v-if="turns.length" aria-label="Perguntas e respostas" class="space-y-6">
          <li
            v-for="turn in turns"
            :key="turn.id"
            ref="latest"
            class="space-y-3 border-b border-border pb-5 last:border-b-0 last:pb-0"
          >
            <p class="rounded-xl bg-muted px-4 py-3 text-sm whitespace-pre-wrap wrap-anywhere">
              <span class="sr-only">Você perguntou: </span>{{ turn.question }}
            </p>
            <p
              v-if="turn.answer"
              class="max-w-prose text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere"
            >
              <span class="sr-only">Resposta: </span>{{ turn.answer }}
            </p>
            <div v-if="turn.sources.length" class="space-y-1">
              <h3 class="text-sm font-semibold">De onde veio</h3>
              <SourceList :sources="turn.sources" label="Registros de origem" />
            </div>
            <p
              v-else-if="turn.origin === 'unsourced' && !turn.capture"
              class="text-sm text-muted-foreground"
            >
              Esta resposta não veio dos seus registros.
            </p>
            <p v-if="turn.incomplete" class="text-sm text-muted-foreground">
              Nem todos os registros foram lidos: pode haver mais sobre isso.
            </p>
            <div
              v-if="turn.capture"
              role="group"
              aria-label="Captura proposta"
              class="space-y-3 rounded-md border border-border p-4 text-sm"
            >
              <p class="font-medium">Criar na caixa de entrada do seu espaço pessoal?</p>
              <p class="whitespace-pre-wrap wrap-anywhere">{{ turn.capture.text }}</p>
              <div v-if="turn.capture.status === 'pending'" class="flex flex-wrap gap-2">
                <Button size="sm" :busy="busy" @click="resolve(turn, true)">Criar item</Button>
                <Button variant="outline" size="sm" :busy="busy" @click="resolve(turn, false)">
                  Descartar
                </Button>
              </div>
              <p v-else-if="turn.capture.status === 'created'" role="status">
                Item criado.
                <RouterLink to="/caixa-de-entrada" class="underline underline-offset-4"
                  >Abrir a caixa de entrada</RouterLink
                >
              </p>
              <p v-else role="status" class="text-muted-foreground">Proposta descartada.</p>
            </div>
          </li>
        </ol>
        <p v-else-if="!pending && !found" class="text-sm text-muted-foreground">
          Por exemplo: "O que tenho para entregar esta semana?"
        </p>

        <div v-if="found" class="space-y-2">
          <h3 class="text-sm font-semibold wrap-anywhere">Mais próximos de "{{ found.query }}"</h3>
          <p v-if="found.results.length === 0" role="status" class="text-sm">
            Não encontrei nada nos registros que posso ler.
          </p>
          <template v-else>
            <p role="status" class="text-sm text-muted-foreground">
              Do mais parecido para o menos. Os últimos podem não ter relação.
            </p>
            <SourceList :sources="found.results" label="Registros encontrados" />
          </template>
          <p v-if="found.incomplete" class="text-sm text-muted-foreground">
            Nem todos os registros foram lidos ainda: repita a busca para ver mais.
          </p>
        </div>

        <div v-if="pending" class="space-y-3">
          <p
            v-if="pending.kind === 'ask'"
            class="rounded-xl bg-muted px-4 py-3 text-sm whitespace-pre-wrap wrap-anywhere"
          >
            {{ pending.text }}
          </p>
          <Skeleton
            :label="pending.kind === 'ask' ? 'Lendo seus registros…' : 'Buscando por significado…'"
          />
        </div>

        <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
        <p v-if="limit" role="status" class="text-sm font-medium">{{ limit }}</p>

        <p v-if="full" role="status" class="text-sm">
          Esta conversa chegou ao limite de {{ ASSISTANT_TURNS_MAX }} perguntas. Toque em Nova
          conversa para continuar.
        </p>
        <form class="space-y-3" @submit.prevent="send('ask')">
          <div class="space-y-1">
            <label for="assistente-pergunta" class="text-sm font-medium">Sua pergunta</label>
            <textarea
              id="assistente-pergunta"
              ref="field"
              v-model="text"
              rows="3"
              :maxlength="ASSISTANT_QUESTION_MAX"
              :class="areaClass"
              @keydown.enter="onEnter"
            />
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-xs text-muted-foreground">
              {{ overview.usage.questionsToday }} de {{ ASSISTANT_DAILY_QUESTIONS }} usos hoje.
              <template v-if="!isOnline">Sem internet: o assistente precisa de conexão.</template>
            </p>
            <div class="flex flex-wrap gap-2">
              <Button
                v-if="overview.semantic"
                variant="outline"
                :disabled="blocked"
                :busy="Boolean(pending)"
                @click="send('search')"
              >
                Buscar por significado
              </Button>
              <Button type="submit" :disabled="blocked || full" :busy="Boolean(pending)">
                Perguntar
              </Button>
            </div>
          </div>
        </form>
      </section>

      <section
        v-if="overview.conversations.length"
        aria-labelledby="assistente-guardadas"
        :class="sectionClass"
        class="space-y-2"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="assistente-guardadas" :class="sectionTitleClass">Conversas guardadas</h2>
          <Button variant="ghost" size="sm" :disabled="busy" @click="remove(null)">
            Apagar todas
          </Button>
        </div>
        <p class="text-sm text-muted-foreground">Ficam na sua conta, e só você vê.</p>
        <ul :class="ruledListClass">
          <li
            v-for="conversation in overview.conversations"
            :key="conversation.id"
            class="flex flex-wrap items-center justify-between gap-3 py-2"
          >
            <div class="min-w-0 flex-1 basis-48">
              <p class="text-sm font-medium wrap-anywhere">{{ conversation.title }}</p>
              <p class="text-xs text-muted-foreground">
                {{ formatDateTime(conversation.updatedAt, timeZone) }}
              </p>
            </div>
            <div class="flex gap-2">
              <Button
                v-if="overview.enabled"
                variant="outline"
                size="sm"
                :disabled="busy || Boolean(pending) || conversation.id === conversationId"
                :aria-label="`Abrir ${conversation.title}`"
                @click="open(conversation.id)"
              >
                {{ conversation.id === conversationId ? 'Aberta' : 'Abrir' }}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :disabled="busy || Boolean(pending)"
                :aria-label="`Apagar ${conversation.title}`"
                @click="remove(conversation)"
              >
                Apagar
              </Button>
            </div>
          </li>
        </ul>
      </section>

      <AssistantSettingsPanel :overview="overview" @changed="load" />
    </template>
  </div>
</template>
