<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  PRACTICE_KINDS,
  type PracticeItem,
  type PracticeKind,
  type PracticeSession,
} from '@lifeos/contracts'
import { usePracticeStore } from '@/core/practice/practice.store'
import { usePracticeData } from '@/core/practice/usePracticeData'
import {
  KIND_LABEL,
  WINDOW_DAYS,
  minutesInWindow,
  progressOf,
  progressText,
  sessionsOf,
} from '@/core/practice/practice.logic'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

/**
 * Prática de leitura e violão (ADR-051). O progresso vem das sessões. Em leitura, as páginas
 * lidas somam no livro; em violão, vale o tempo e o número de sessões.
 */
usePracticeData()
const practice = usePracticeStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const today = computed(() => todayIn(timeZone.value))

const VIEW_LABEL = { active: 'Em andamento', archived: 'Arquivados', deleted: 'Lixeira' } as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('active')

const feedback = ref<string | null>(null)
const selectedId = ref<string | null>(null)

// Registro de sessão
const sessionItemId = ref('')
const sessionDate = ref('')
const sessionMinutes = ref<number | string>('')
const sessionPages = ref<number | string>('')
const sessionNote = ref('')

// Editor de item
const kind = ref<PracticeKind>('leitura')
const title = ref('')
const totalPages = ref<number | string>('')
const notes = ref('')

const selected = computed(() => practice.items.find((item) => item.id === selectedId.value) ?? null)
const activeItems = computed(() => practice.items.filter((item) => item.state === 'active'))
const itemById = computed(() => new Map(practice.items.map((item) => [item.id, item])))
const selectedSessionItem = computed(() => itemById.value.get(sessionItemId.value) ?? null)

const visible = computed(() =>
  byUpdatedDesc(practice.items.filter((item) => item.state === view.value)),
)

/** Sessões mais recentes primeiro, de qualquer item. */
const recent = computed(() =>
  [...practice.sessions]
    .sort((a, b) =>
      a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1,
    )
    .slice(0, 10),
)

const weekMinutes = computed(() => minutesInWindow(practice.sessions, today.value, WINDOW_DAYS))

function progressOfItem(item: PracticeItem) {
  return progressOf(item, sessionsOf(practice.sessions, item.id))
}

function dateText(date: string): string {
  return `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
}

function titleOf(session: PracticeSession): string {
  return itemById.value.get(session.itemId)?.title ?? 'Item removido'
}

function optionalNumber(value: number | string): number | null {
  // v-model em input type="number" entrega número ou texto vazio; vazio vira "sem valor".
  const raw = String(value ?? '').trim()
  return raw === '' ? null : Number(raw)
}

function resetSession(): void {
  sessionItemId.value = ''
  sessionDate.value = ''
  sessionMinutes.value = ''
  sessionPages.value = ''
  sessionNote.value = ''
}

async function registerSession(): Promise<void> {
  feedback.value = null
  practice.clearActionError()
  const minutes = optionalNumber(sessionMinutes.value)
  if (minutes === null) {
    practice.reportActionError('Informe os minutos da sessão.')
    return
  }
  const ok = await practice.addSession({
    itemId: sessionItemId.value,
    date: sessionDate.value || today.value,
    minutes,
    pages:
      selectedSessionItem.value?.kind === 'leitura' ? optionalNumber(sessionPages.value) : null,
    note: sessionNote.value,
  })
  if (ok) {
    feedback.value = 'Sessão registrada.'
    resetSession()
  }
}

async function removeSession(session: PracticeSession): Promise<void> {
  feedback.value = null
  const ok = await practice.removeSession(session)
  if (ok) feedback.value = `Sessão de ${titleOf(session)} excluída.`
}

function open(item: PracticeItem): void {
  selectedId.value = item.id
  kind.value = item.kind
  title.value = item.title
  totalPages.value = item.totalPages ?? ''
  notes.value = item.notes
  feedback.value = null
  practice.clearActionError()
}

function resetItem(): void {
  selectedId.value = null
  kind.value = 'leitura'
  title.value = ''
  totalPages.value = ''
  notes.value = ''
  practice.clearActionError()
}

async function saveItem(): Promise<void> {
  feedback.value = null
  practice.clearActionError()
  const current = selected.value
  const input = {
    kind: kind.value,
    title: title.value,
    totalPages: kind.value === 'leitura' ? optionalNumber(totalPages.value) : null,
    notes: notes.value,
  }
  const ok = current ? await practice.updateItem(current, input) : await practice.createItem(input)
  if (ok) {
    feedback.value = current ? 'Item salvo.' : 'Item criado.'
    if (!current) resetItem()
  }
}

async function changeState(
  item: PracticeItem,
  state: 'active' | 'archived' | 'deleted',
): Promise<void> {
  feedback.value = null
  const ok = await practice.setItemState(item, state)
  if (ok) {
    feedback.value =
      state === 'deleted'
        ? `${item.title} foi para a lixeira.`
        : state === 'archived'
          ? `${item.title} foi arquivado.`
          : `${item.title} voltou para em andamento.`
    if (selectedId.value === item.id) resetItem()
  }
}
</script>

<template>
  <div class="space-y-8">
    <PageHeader
      title="Prática"
      description="Leitura e violão com sessões e progresso. Tudo fica privado na sua conta."
    />

    <p v-if="practice.error" role="alert" class="text-sm text-destructive">{{ practice.error }}</p>
    <p v-if="practice.actionError" role="alert" class="text-sm text-destructive">
      {{ practice.actionError }}
    </p>
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>

    <section aria-labelledby="pratica-resumo" class="space-y-3">
      <h2 id="pratica-resumo" class="text-base font-semibold">Resumo</h2>
      <ul class="grid gap-3 sm:grid-cols-2">
        <li class="rounded-lg border border-border bg-card p-4">
          <p class="text-xs text-muted-foreground">Minutos nos últimos {{ WINDOW_DAYS }} dias</p>
          <p class="text-2xl font-semibold">{{ weekMinutes }}</p>
        </li>
        <li class="rounded-lg border border-border bg-card p-4">
          <p class="text-xs text-muted-foreground">Itens em andamento</p>
          <p class="text-2xl font-semibold">{{ activeItems.length }}</p>
        </li>
      </ul>
    </section>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section
        aria-labelledby="pratica-registrar"
        class="space-y-4 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="pratica-registrar" class="text-base font-semibold">Registrar sessão</h2>
        <p
          v-if="activeItems.length === 0"
          class="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground"
        >
          Cadastre um livro ou um estudo de violão no formulário ao lado para registrar sessões.
        </p>
        <form v-else class="grid gap-3" novalidate @submit.prevent="registerSession">
          <div class="space-y-1">
            <label for="pratica-item" class="text-sm font-medium">Item</label>
            <select id="pratica-item" v-model="sessionItemId" :class="fieldClass">
              <option value="" disabled>Escolha um item</option>
              <option v-for="item in activeItems" :key="item.id" :value="item.id">
                {{ item.title }} ({{ KIND_LABEL[item.kind] }})
              </option>
            </select>
          </div>
          <div class="grid gap-3 sm:grid-cols-3">
            <div class="space-y-1">
              <label for="pratica-data" class="text-sm font-medium">Data</label>
              <input id="pratica-data" v-model="sessionDate" type="date" :class="fieldClass" />
            </div>
            <div class="space-y-1">
              <label for="pratica-minutos" class="text-sm font-medium">Minutos</label>
              <input
                id="pratica-minutos"
                v-model="sessionMinutes"
                type="number"
                min="1"
                max="600"
                step="1"
                :class="fieldClass"
              />
            </div>
            <div v-if="selectedSessionItem?.kind === 'leitura'" class="space-y-1">
              <label for="pratica-paginas" class="text-sm font-medium">Páginas lidas</label>
              <input
                id="pratica-paginas"
                v-model="sessionPages"
                type="number"
                min="0"
                step="1"
                :class="fieldClass"
              />
            </div>
          </div>
          <div class="space-y-1">
            <label for="pratica-nota" class="text-sm font-medium">Observação (opcional)</label>
            <input
              id="pratica-nota"
              v-model="sessionNote"
              type="text"
              maxlength="500"
              :class="fieldClass"
              placeholder="Ex.: capítulo 3, escala de Sol"
            />
          </div>
          <div class="flex flex-wrap gap-2">
            <Button type="submit" :busy="practice.isBusy" :disabled="!practice.ready">
              Registrar sessão
            </Button>
          </div>
        </form>
      </section>

      <section
        aria-labelledby="pratica-editor"
        class="space-y-4 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="pratica-editor" class="text-base font-semibold">
          {{ selected ? 'Editar item' : 'Novo item' }}
        </h2>
        <form class="grid gap-3" novalidate @submit.prevent="saveItem">
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="pratica-tipo" class="text-sm font-medium">Tipo</label>
              <select
                id="pratica-tipo"
                v-model="kind"
                :class="fieldClass"
                :disabled="selected !== null"
              >
                <option v-for="option in PRACTICE_KINDS" :key="option" :value="option">
                  {{ KIND_LABEL[option] }}
                </option>
              </select>
            </div>
            <div v-if="kind === 'leitura'" class="space-y-1">
              <label for="pratica-total" class="text-sm font-medium">Total de páginas</label>
              <input
                id="pratica-total"
                v-model="totalPages"
                type="number"
                min="1"
                step="1"
                :class="fieldClass"
                placeholder="Opcional"
              />
            </div>
          </div>
          <div class="space-y-1">
            <label for="pratica-titulo" class="text-sm font-medium">Título</label>
            <input
              id="pratica-titulo"
              v-model="title"
              type="text"
              maxlength="200"
              :class="fieldClass"
              placeholder="Ex.: Dom Casmurro, Bossa nova em Sol"
            />
          </div>
          <div class="space-y-1">
            <label for="pratica-notas" class="text-sm font-medium">Notas</label>
            <textarea id="pratica-notas" v-model="notes" maxlength="2000" :class="areaClass" />
          </div>
          <p v-if="selected" class="text-xs text-muted-foreground">
            O tipo não muda depois de criado: as sessões dependem dele.
          </p>
          <div class="flex flex-wrap gap-2">
            <Button type="submit" :busy="practice.isBusy" :disabled="!practice.ready">
              {{ selected ? 'Salvar item' : 'Criar item' }}
            </Button>
            <Button variant="ghost" type="button" @click="resetItem">Novo item</Button>
          </div>
        </form>
      </section>
    </div>

    <section aria-labelledby="pratica-itens" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pratica-itens" class="text-base font-semibold">
          {{ VIEW_LABEL[view] }} ({{ visible.length }})
        </h2>
        <div class="flex gap-2" role="group" aria-label="Mostrar">
          <Button
            v-for="option in Object.keys(VIEW_LABEL) as View[]"
            :key="option"
            :variant="view === option ? 'default' : 'ghost'"
            size="sm"
            :aria-pressed="view === option"
            @click="view = option"
          >
            {{ VIEW_LABEL[option] }}
          </Button>
        </div>
      </div>

      <p
        v-if="visible.length === 0"
        class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
      >
        Nada por aqui.
      </p>
      <ul v-else class="space-y-2">
        <li
          v-for="item in visible"
          :key="item.id"
          class="space-y-2 rounded-lg border border-border bg-card p-4"
          :class="selectedId === item.id ? 'ring-2 ring-ring' : ''"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="min-w-0 truncate font-medium">{{ item.title }}</p>
            <span class="text-xs text-muted-foreground">{{ KIND_LABEL[item.kind] }}</span>
          </div>
          <p class="text-sm">{{ progressText(item, progressOfItem(item)) }}</p>
          <div class="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              :aria-label="`Editar ${item.title}`"
              :disabled="practice.isBusy || !practice.ready"
              @click="open(item)"
            >
              Editar
            </Button>
            <Button
              v-if="view === 'active'"
              variant="ghost"
              size="sm"
              :aria-label="`Arquivar ${item.title}`"
              :disabled="practice.isBusy || !practice.ready"
              @click="changeState(item, 'archived')"
            >
              Arquivar
            </Button>
            <Button
              v-if="view === 'archived'"
              variant="outline"
              size="sm"
              :aria-label="`Reativar ${item.title}`"
              :disabled="practice.isBusy || !practice.ready"
              @click="changeState(item, 'active')"
            >
              Reativar
            </Button>
            <Button
              v-if="view !== 'deleted'"
              variant="ghost"
              size="sm"
              :aria-label="`Enviar para a lixeira: ${item.title}`"
              :disabled="practice.isBusy || !practice.ready"
              @click="changeState(item, 'deleted')"
            >
              Lixeira
            </Button>
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar ${item.title}`"
              :disabled="practice.isBusy || !practice.ready"
              @click="changeState(item, 'active')"
            >
              Restaurar
            </Button>
          </div>
        </li>
      </ul>
    </section>

    <section aria-labelledby="pratica-sessoes" class="space-y-3">
      <h2 id="pratica-sessoes" class="text-base font-semibold">Sessões recentes</h2>
      <p
        v-if="recent.length === 0"
        class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
      >
        Nenhuma sessão registrada ainda.
      </p>
      <ul v-else class="divide-y divide-border rounded-lg border border-border bg-card">
        <li
          v-for="session in recent"
          :key="session.id"
          class="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
        >
          <div class="min-w-0">
            <p class="font-medium">{{ titleOf(session) }}</p>
            <p class="text-muted-foreground">
              {{ dateText(session.date) }} · {{ session.minutes }} min
              <template v-if="session.pages !== null"> · {{ session.pages }} páginas</template>
              <template v-if="session.note"> · {{ session.note }}</template>
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Excluir sessão de ${titleOf(session)} em ${dateText(session.date)}`"
            :disabled="practice.isBusy || !practice.ready"
            @click="removeSession(session)"
          >
            Excluir
          </Button>
        </li>
      </ul>
    </section>
  </div>
</template>
