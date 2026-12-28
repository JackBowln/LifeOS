<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Camera, LayoutGrid, Plus } from 'lucide-vue-next'
import type { ThemePreference } from '@lifeos/contracts'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSpotifyWatch } from '@/core/music/spotify-watch'
import { monthOf } from '@/core/finance/finance.logic'
import { useFinanceData } from '@/core/finance/useFinanceData'
import { useHabitsData } from '@/core/habits/useHabitsData'
import { useScheduleData } from '@/core/schedule/useScheduleData'
import { useSheet } from '@/core/ui/useSheet'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { todaySummary, todayIn, type TodaySummary } from '@/core/work/work.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import {
  DEFAULT_TODAY_LAYOUT,
  TODAY_WIDGET_LABEL,
  placeWidget,
  setWidgetVisible,
  setWidgetWidth,
  type TodayLayout,
  type TodayWidgetId,
} from '@/core/today/today-layout'
import { env } from '@/core/config/env'
import { formatLongDate, greetingFor, hourInTimeZone } from '@/shared/lib/format'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { sectionClass } from '@/shared/ui/section.variants'
import AddCardsDialog from './AddCardsDialog.vue'
import { TODAY_CARDS, isCardAvailable } from './cards'
import ExpensesWidget from './ExpensesWidget.vue'
import GitHubWidget from './GitHubWidget.vue'
import HabitsWidget from './HabitsWidget.vue'
import MusicWidget from './MusicWidget.vue'
import ScheduleWidget from './ScheduleWidget.vue'
import TodayCard from './TodayCard.vue'
import UrgentStrip from './UrgentStrip.vue'
import { useWidgetDrag } from './useWidgetDrag'

const spaces = useSpacesStore()
const preferences = usePreferencesStore()
const work = useWorkStore()
useWorkspaceData()

const THEME_LABELS: Record<ThemePreference, string> = {
  light: 'Claro',
  dark: 'Escuro',
  system: 'Automático (sistema)',
}

// Relógio atualizado a cada minuto, suficiente para saudação e data.
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (now.value = new Date()), 60_000)
})
onUnmounted(() => clearInterval(timer))

const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const greeting = computed(() => greetingFor(hourInTimeZone(now.value, timeZone.value)))
const dateLabel = computed(() => formatLongDate(now.value, timeZone.value))

const today = computed(() => todayIn(timeZone.value, now.value))
const summary = computed(() =>
  todaySummary(
    work.tasks,
    work.inboxItems.filter((item) => item.state === 'active').length,
    work.projects,
    today.value,
  ),
)
// ---------- Disposição dos cartões (guardada na conta, ADR-036; organizada na tela, ADR-134) ----------

const saved = computed<TodayLayout>(() => preferences.prefs.todayLayout)
const same = (a: TodayLayout, b: TodayLayout) => JSON.stringify(a) === JSON.stringify(b)

/** Rascunho da organização: só vai para a conta em Concluído. */
const draft = ref<TodayLayout>([])
const { open: editing } = useSheet(() => !same(draft.value, saved.value), {
  title: 'Descartar a nova disposição?',
  text: 'As mudanças nos cartões do Hoje ainda não foram salvas.',
})
const layout = computed<TodayLayout>(() => (editing.value ? draft.value : saved.value))
// A disposição da conta pode chegar depois de Editar: vale ela, se nada foi mudado ainda.
watch(saved, (now, before) => {
  if (same(draft.value, before)) draft.value = now
})

/** Widget de música (seção 3): o Spotify só é consultado enquanto o bloco estiver visível. */
useSpotifyWatch(() => layout.value.some((item) => item.id === 'musica' && item.visible))

/** Só os check-ins de hoje, e só com o bloco visível: o histórico completo fica para o módulo Hábitos. */
useHabitsData(() =>
  layout.value.some((item) => item.id === 'habitos' && item.visible) ? today.value : null,
)

/** Só os lançamentos do mês, e só com o bloco visível. */
const month = computed(() => monthOf(today.value))
useFinanceData(() =>
  layout.value.some((item) => item.id === 'despesas' && item.visible) ? month.value : null,
)

/** Só os períodos que ainda não terminaram, e só com o bloco visível. */
useScheduleData(() =>
  layout.value.some((item) => item.id === 'folgas' && item.visible) ? today.value : null,
)

/** Cartões de um número só. */
const FIGURES: Partial<Record<TodayWidgetId, (s: TodaySummary) => number>> = {
  atrasadas: (s) => s.overdue,
  hoje: (s) => s.dueToday,
  caixa: (s) => s.inboxPending,
  projetos: (s) => s.projectsActive,
}

/** Zero recua; tarefa atrasada chama. O texto do bloco diz o mesmo que a cor. */
function figureTone(id: TodayWidgetId, value: number): string {
  if (value === 0) return 'text-muted-foreground'
  return id === 'atrasadas' ? 'text-destructive' : ''
}

/** Cartões visíveis, na ordem escolhida pelo usuário. */
const blocks = computed(() =>
  layout.value.filter((item) => item.visible && isCardAvailable(item.id)),
)
const visibleIds = computed(() => blocks.value.map((item) => item.id))
const hiddenIds = computed(() =>
  layout.value.filter((item) => !item.visible && isCardAvailable(item.id)).map((item) => item.id),
)

const showData = computed(() => work.ready && !work.error)
/** Números e faixa dependem das tarefas; os outros cartões cuidam da própria leitura. */
const needsWork = (id: TodayWidgetId) => id === 'urgentes' || id in FIGURES

const adding = ref(false)
const announcement = ref('')
const bar = useTemplateRef<HTMLElement>('bar')
const grid = useTemplateRef<HTMLElement>('grid')
const drag = useWidgetDrag({ grid, ids: () => visibleIds.value, onDrop: place })
const dragging = drag.state

/** O cartão muda de lugar no DOM, e o navegador tira o foco de quem é movido. */
async function focusOn(id: string): Promise<void> {
  await nextTick()
  document.getElementById(id)?.focus()
}

async function startEditing(): Promise<void> {
  draft.value = saved.value
  announcement.value = ''
  editing.value = true
  await nextTick()
  bar.value?.focus({ preventScroll: true })
}

function finishEditing(save: boolean): void {
  if (save && !same(draft.value, saved.value)) preferences.update({ todayLayout: draft.value })
  editing.value = false
  void focusOn('hoje-editar')
}

function place(id: TodayWidgetId, index: number): void {
  draft.value = placeWidget(draft.value, id, index)
  announcement.value = `${TODAY_WIDGET_LABEL[id]}: posição ${index + 1} de ${blocks.value.length}.`
}

function move(id: TodayWidgetId, delta: -1 | 1): void {
  const index = visibleIds.value.indexOf(id) + delta
  place(id, index)
  // Na ponta, o botão usado fica desabilitado: o foco vai para o da outra direção.
  const atEdge = index === (delta === -1 ? 0 : blocks.value.length - 1)
  void focusOn(`${(delta === -1) !== atEdge ? 'antes' : 'depois'}-${id}`)
}

function resize(id: TodayWidgetId, wide: boolean): void {
  draft.value = setWidgetWidth(draft.value, id, wide ? 1 : 2)
  announcement.value = `${TODAY_WIDGET_LABEL[id]}: ${wide ? 'estreito' : 'largo'}.`
}

function show(id: TodayWidgetId): void {
  draft.value = setWidgetVisible(draft.value, id, true)
}

async function addFromEmpty(): Promise<void> {
  await startEditing()
  adding.value = true
}

function hide(id: TodayWidgetId): void {
  const index = visibleIds.value.indexOf(id)
  draft.value = setWidgetVisible(draft.value, id, false)
  announcement.value = `${TODAY_WIDGET_LABEL[id]}: escondido.`
  const next = visibleIds.value[index] ?? visibleIds.value[index - 1]
  void focusOn(next ? `esconder-${next}` : 'hoje-adicionar')
}

function restoreDefault(): void {
  draft.value = DEFAULT_TODAY_LAYOUT.map((item) => ({ ...item }))
  announcement.value = 'Disposição padrão de volta.'
}

function cardStyle(id: TodayWidgetId): Record<string, string | number> | undefined {
  const now = dragging.value
  if (!now) return undefined
  return {
    order: now.order.indexOf(id),
    ...(now.id === id && { transform: `translate(${now.x}px, ${now.y}px)` }),
  }
}

const preferenceRows = computed(() => [
  { label: 'Fuso horário', value: timeZone.value },
  { label: 'Moeda', value: preferences.prefs.currency },
  {
    label: 'Primeiro dia da semana',
    value: preferences.prefs.firstDayOfWeek === 'monday' ? 'Segunda-feira' : 'Domingo',
  },
  {
    label: 'Tema',
    value: THEME_LABELS[preferences.prefs.theme],
  },
])
</script>

<template>
  <div class="space-y-6">
    <PageHeader :title="`${greeting}!`" :description="dateLabel">
      <template v-if="!editing" #actions>
        <RouterLink
          to="/colecoes?foto=1"
          :class="buttonVariants({ variant: 'outline', size: 'sm' })"
        >
          <Camera class="size-4" aria-hidden="true" />
          Cadastrar por foto
        </RouterLink>
        <Button
          id="hoje-editar"
          variant="outline"
          size="sm"
          aria-label="Editar o Hoje"
          @click="startEditing"
        >
          <LayoutGrid class="size-4" aria-hidden="true" />
          Editar
        </Button>
      </template>
    </PageHeader>

    <!-- Só quando o seletor da barra lateral não está na tela: no celular ou com a barra recolhida. -->
    <p
      class="text-sm text-muted-foreground"
      :class="{ 'md:hidden': !preferences.prefs.sidebarCollapsed }"
      data-testid="hoje-espaco"
    >
      Espaço ativo:
      <span class="font-medium text-foreground">{{ spaces.activeSpace?.name ?? 'Pessoal' }}</span>
    </p>

    <p v-if="!work.ready" role="status" class="sr-only">Carregando seus dados…</p>
    <p v-else-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>

    <template v-if="editing">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="max-w-prose text-sm text-muted-foreground">
          Arraste pela alça ou use os botões de cada cartão. Nada muda na sua conta até Concluído.
        </p>
        <Button variant="ghost" size="sm" @click="restoreDefault">Restaurar padrão</Button>
      </div>
      <!-- Fica logo abaixo da barra do topo enquanto a página rola. -->
      <div
        ref="bar"
        role="group"
        aria-label="Organizar o Hoje"
        tabindex="-1"
        class="sticky top-18 z-20 flex flex-wrap items-center gap-x-1 gap-y-2 rounded-2xl border border-border bg-popover p-2 shadow-sm"
      >
        <Button
          id="hoje-adicionar"
          variant="ghost"
          size="sm"
          aria-label="Adicionar cartões"
          class="px-2!"
          @click="adding = true"
        >
          <Plus class="size-4" aria-hidden="true" />
          Adicionar
        </Button>
        <div class="ml-auto flex gap-2">
          <Button variant="outline" size="sm" @click="finishEditing(false)">Cancelar</Button>
          <Button size="sm" @click="finishEditing(true)">Concluído</Button>
        </div>
      </div>
      <p class="sr-only" aria-live="polite">{{ announcement }}</p>
    </template>

    <div v-if="blocks.length === 0" :class="sectionClass" class="space-y-3">
      <p class="text-sm text-muted-foreground">Todos os cartões do Hoje estão escondidos.</p>
      <Button v-if="!editing" variant="outline" size="sm" @click="addFromEmpty">
        <Plus class="size-4" aria-hidden="true" />
        Adicionar cartões
      </Button>
    </div>

    <div ref="grid" class="relative grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
      <template v-for="(block, index) in blocks" :key="block.id">
        <Skeleton
          v-if="!editing && !work.ready && needsWork(block.id)"
          :count="1"
          :class="block.width === 2 ? 'col-span-2' : ''"
          :block-class="TODAY_CARDS[block.id].figure ? 'h-32' : 'h-40'"
        />
        <TodayCard
          v-else-if="editing || showData || !needsWork(block.id)"
          :id="block.id"
          :wide="block.width === 2"
          :editing="editing"
          :first="index === 0"
          :last="index === blocks.length - 1"
          :dragging="dragging?.id === block.id"
          :style="cardStyle(block.id)"
          @move="move(block.id, $event)"
          @resize="resize(block.id, block.width === 2)"
          @hide="hide(block.id)"
          @grab="drag.begin($event, block.id)"
        >
          <template v-if="!needsWork(block.id) || showData">
            <p
              v-if="FIGURES[block.id]"
              class="mt-2 text-5xl font-bold tracking-tight tabular-nums"
              :class="figureTone(block.id, FIGURES[block.id]!(summary))"
              :data-testid="`widget-${block.id}`"
            >
              {{ FIGURES[block.id]!(summary) }}
            </p>
            <UrgentStrip v-else-if="block.id === 'urgentes'" :today="today" :editing="editing" />
            <MusicWidget v-else-if="block.id === 'musica'" />
            <HabitsWidget v-else-if="block.id === 'habitos'" :today="today" />
            <ExpensesWidget v-else-if="block.id === 'despesas'" :month="month" />
            <ScheduleWidget v-else-if="block.id === 'folgas'" :today="today" />
            <GitHubWidget v-else-if="block.id === 'github'" />
            <dl v-else class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <template v-for="row in preferenceRows" :key="row.label">
                <dt class="text-muted-foreground">{{ row.label }}</dt>
                <dd class="font-medium">{{ row.value }}</dd>
              </template>
            </dl>
          </template>
        </TodayCard>
      </template>
    </div>

    <AddCardsDialog v-model:open="adding" :hidden="hiddenIds" @add="show" />
  </div>
</template>
