<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  INBOX_KINDS,
  INBOX_TEXT_MAX,
  parseInboxCaptureHash,
  type InboxItem,
  type InboxKind,
  type InboxVersion,
} from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useCreateLink } from '@/core/ui/useRecordLink'
import { useAuthStore } from '@/core/auth/auth.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import TrashList from '@/core/ui/TrashList.vue'
import { useToastStore } from '@/core/ui/toast.store'
import { formatDateTime } from '@/shared/lib/format'
import HistoryPanel from '@/shared/ui/HistoryPanel.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass, areaClass } from '@/shared/ui/field.variants'
import { buttonVariants } from '@/shared/ui/button.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import GmailSection from './GmailSection.vue'

useWorkspaceData()
const work = useWorkStore()
const spaces = useSpacesStore()
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')
const toast = useToastStore()
const auth = useAuthStore()
const preferences = usePreferencesStore()

const KIND_LABEL: Record<InboxKind, string> = {
  note: 'Nota',
  link: 'Link',
  idea: 'Ideia',
  task: 'Tarefa',
}

const text = ref('')
const url = ref('')
const kind = ref<InboxKind>('note')
const feedback = ref<string | null>(null)
const formError = ref<string | null>(null)

useCreateLink(
  () => work.ready,
  () => 'captura-texto',
)

// Página enviada pela extensão (ADR-148). Só preenche: qualquer site pode montar este endereço.
const route = useRoute()
const sent = parseInboxCaptureHash(route.hash)
if (sent) {
  text.value = sent.text
  url.value = sent.url ?? ''
  kind.value = sent.kind
  feedback.value = 'Página recebida. Para guardar, toque em Capturar ou aperte Enter.'
  void useRouter().replace({ query: route.query })
  // O botão só aceita foco quando os dados chegam. Quem já está em outro campo fica onde está.
  onMounted(() =>
    watch(
      () => work.ready,
      (ready) => {
        if (ready && text.value && document.activeElement === document.body)
          document.getElementById('captura-enviar')?.focus()
      },
      { immediate: true, flush: 'post' },
    ),
  )
}

const pending = computed(() => work.inboxItems.filter((item) => item.state === 'active'))

/** Itens que já saíram da caixa, do mais recente para o mais antigo. A lixeira fica de fora. */
const HANDLED_STEP = 20
const handledMax = ref(HANDLED_STEP)
const handled = computed(() =>
  work.inboxItems
    .filter((item) => item.state === 'archived')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
)

const trashed = computed(() => work.inboxItems.filter((item) => item.state === 'deleted'))
/** O texto capturado pode ter várias linhas: na lixeira basta o começo. */
function trashLabel({ text }: InboxItem): string {
  const line = text.trim().split('\n')[0]!
  return line.length > 80 ? `${line.slice(0, 80)}…` : line
}

function stepOf(entry: InboxItem | InboxVersion): string {
  const what =
    entry.state === 'deleted'
      ? 'Na lixeira'
      : entry.state === 'active'
        ? entry.version === 0
          ? 'Capturado'
          : 'De volta à caixa'
        : entry.processedTaskId
          ? 'Virou tarefa'
          : 'Arquivado'
  const when = formatDateTime(entry.updatedAt, preferences.prefs.timeZone || env.defaultTimeZone)
  return `${what} em ${when}, por ${entry.updatedBy === auth.user?.uid ? 'você' : 'outra pessoa'}`
}

async function capture(): Promise<void> {
  feedback.value = null
  formError.value = null
  const ok = await work.captureInbox({
    text: text.value,
    url: url.value.trim() || null,
    kind: kind.value,
  })
  if (ok) {
    text.value = ''
    url.value = ''
    feedback.value = 'Capturado. Processe quando quiser.'
  } else {
    formError.value = work.actionError
  }
}

function itemById(id: string) {
  return work.inboxItems.find((entry) => entry.id === id)
}

function toTask(id: string): Promise<void> {
  const item = itemById(id)
  if (!item) return Promise.resolve()
  return listAction(() => work.processInbox(item), 'Item transformado em tarefa.')
}

function archive(id: string): Promise<void> {
  const item = itemById(id)
  if (!item) return Promise.resolve()
  return listAction(() => work.setInboxState(item, 'archived'), 'Item arquivado.')
}

async function trash(id: string): Promise<void> {
  const item = itemById(id)
  if (!item) return
  feedback.value = null
  listError.value = null
  await toast.removeWithUndo(item, {
    store: work,
    list: () => work.inboxItems,
    remove: () => work.setInboxState(item, 'deleted'),
    restore: (latest) => work.setInboxState(latest, item.state),
    removed: 'Item enviado para a lixeira.',
    restored: 'Item de volta à caixa de entrada.',
  })
}

const listError = ref<string | null>(null)

/** Ações da lista: mostram o erro da última tentativa, sem repetir erros do formulário. */
async function listAction(action: () => Promise<boolean>, success: string): Promise<void> {
  feedback.value = null
  listError.value = null
  if (await action()) feedback.value = success
  else listError.value = work.actionError
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Caixa de entrada"
      description="Capture rápido e decida depois: vire tarefa, arquive ou descarte."
    />

    <p v-if="!canEdit" role="status" class="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
      Você lê este espaço: pode ver o que foi capturado. Capturar e processar fica com quem edita.
    </p>
    <section v-else aria-labelledby="capturar" :class="sectionClass" class="space-y-3">
      <h2 id="capturar" :class="sectionTitleClass">Capturar</h2>
      <form class="grid gap-3" novalidate @submit.prevent="capture">
        <div class="space-y-1">
          <label for="captura-texto" class="text-sm font-medium">O que você quer guardar?</label>
          <textarea
            id="captura-texto"
            v-model="text"
            :class="areaClass"
            :maxlength="INBOX_TEXT_MAX"
            placeholder="Ex.: Renovar o seguro do carro até março"
          />
        </div>
        <div class="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <div class="space-y-1">
            <label for="captura-link" class="text-sm font-medium">Link (opcional)</label>
            <input
              id="captura-link"
              v-model="url"
              type="url"
              inputmode="url"
              :class="fieldClass"
              placeholder="https://"
            />
          </div>
          <div class="space-y-1">
            <label for="captura-tipo" class="text-sm font-medium">Tipo</label>
            <select id="captura-tipo" v-model="kind" :class="fieldClass">
              <option v-for="option in INBOX_KINDS" :key="option" :value="option">
                {{ KIND_LABEL[option] }}
              </option>
            </select>
          </div>
        </div>
        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
        <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
        <div>
          <Button id="captura-enviar" type="submit" :busy="work.isBusy" :disabled="!work.ready"
            >Capturar</Button
          >
        </div>
      </form>
    </section>

    <section aria-labelledby="pendentes" :class="sectionClass" class="space-y-3">
      <h2 id="pendentes" :class="sectionTitleClass">Pendentes ({{ pending.length }})</h2>
      <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>
      <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
      <Skeleton v-else-if="!work.ready" label="Carregando a caixa de entrada…" />
      <p v-else-if="pending.length === 0" :class="emptyClass">
        Nada pendente. Quando você capturar algo, aparece aqui.
      </p>

      <ul v-else :class="ruledListClass">
        <li v-for="item in pending" :key="item.id" class="space-y-3 px-3 py-4">
          <div class="min-w-0 space-y-1">
            <p class="whitespace-pre-line break-words text-sm">{{ item.text }}</p>
            <p class="text-xs text-muted-foreground">
              {{ KIND_LABEL[item.kind] }}
              <template v-if="item.url">
                ·
                <a
                  :href="item.url"
                  rel="noopener noreferrer"
                  target="_blank"
                  class="underline-offset-4 hover:underline"
                  >{{ item.url }}</a
                >
              </template>
            </p>
          </div>
          <div v-if="canEdit" class="flex flex-wrap gap-2">
            <Button size="sm" :disabled="work.isBusy || !work.ready" @click="toTask(item.id)"
              >Virar tarefa</Button
            >
            <Button
              variant="outline"
              size="sm"
              :disabled="work.isBusy || !work.ready"
              @click="archive(item.id)"
              >Arquivar</Button
            >
            <Button
              variant="ghost"
              size="sm"
              :disabled="work.isBusy || !work.ready"
              @click="trash(item.id)"
              >Lixeira</Button
            >
          </div>
          <HistoryPanel
            v-if="item.version > 0"
            :title="item.text"
            :load="() => work.loadInboxHistory(item)"
            :describe="stepOf"
          />
        </li>
      </ul>

      <p class="text-sm text-muted-foreground">
        <RouterLink to="/tarefas" :class="buttonVariants({ variant: 'ghost', size: 'sm' })"
          >Ir para tarefas</RouterLink
        >
      </p>
    </section>

    <section
      v-if="handled.length"
      aria-labelledby="tratados"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="tratados" :class="sectionTitleClass">Já tratados ({{ handled.length }})</h2>
      <ul :class="ruledListClass">
        <li
          v-for="item in handled.slice(0, handledMax)"
          :key="item.id"
          class="min-w-0 space-y-1 px-3 py-4"
        >
          <p class="text-sm break-words whitespace-pre-line">{{ item.text }}</p>
          <p class="text-xs text-muted-foreground">{{ stepOf(item) }}</p>
          <HistoryPanel
            :title="item.text"
            :load="() => work.loadInboxHistory(item)"
            :describe="stepOf"
          />
        </li>
      </ul>
      <Button
        v-if="handled.length > handledMax"
        variant="outline"
        size="sm"
        @click="handledMax += HANDLED_STEP"
      >
        Mostrar mais
      </Button>
    </section>

    <TrashList
      title="Lixeira"
      :class="sectionClass"
      :items="trashed"
      :label="trashLabel"
      :store="work"
      :restore="(item) => work.setInboxState(item, 'active')"
      :can-restore="canEdit"
      :busy="work.isBusy"
    />

    <GmailSection v-if="env.gmail" />
  </div>
</template>
