<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowDown,
  ArrowUp,
  CalendarOff,
  Camera,
  CircleAlert,
  FolderKanban,
  Inbox,
  Music,
  Pause,
  Play,
  Repeat,
  Settings2,
  SlidersHorizontal,
  Sun,
  TriangleAlert,
  Wallet,
} from 'lucide-vue-next'
import type { ThemePreference } from '@lifeos/contracts'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useMusicStore } from '@/core/music/music.store'
import { useSpotifyWatch } from '@/core/music/spotify-watch'
import {
  SPOTIFY_STATE_LABEL,
  issueText,
  primaryAction,
  showsControls,
} from '@/core/integrations/spotify.logic'
import { monthOf } from '@/core/finance/finance.logic'
import { useFinanceData } from '@/core/finance/useFinanceData'
import { useHabitsData } from '@/core/habits/useHabitsData'
import { useScheduleData } from '@/core/schedule/useScheduleData'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { dueStateOf, todaySummary, todayIn, type TodaySummary } from '@/core/work/work.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import {
  DEFAULT_TODAY_LAYOUT,
  TODAY_WIDGET_LABEL,
  moveWidget,
  setWidgetVisible,
  setWidgetWidth,
  type TodayLayout,
  type TodayWidgetId,
  type TodayWidth,
} from '@/core/today/today-layout'
import { env } from '@/core/config/env'
import { formatLongDate, greetingFor, hourInTimeZone } from '@/shared/lib/format'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import CoverImage from '@/shared/ui/CoverImage.vue'
import SpotifyIcon from '@/shared/ui/SpotifyIcon.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import ExpensesWidget from './ExpensesWidget.vue'
import HabitsWidget from './HabitsWidget.vue'
import ScheduleWidget from './ScheduleWidget.vue'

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
const urgent = computed(() =>
  work.tasks
    .filter(
      (task) =>
        task.state === 'active' && ['overdue', 'today'].includes(dueStateOf(task, today.value)),
    )
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    .slice(0, 5),
)

// ---------- Disposição dos blocos (guardada na conta, ADR-036) ----------

const layout = computed<TodayLayout>(() => preferences.prefs.todayLayout)

/** Widget de música (seção 3): o Spotify só é consultado enquanto o bloco estiver visível. */
const music = useMusicStore()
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

function commitLayout(next: TodayLayout): void {
  preferences.update({ todayLayout: next })
}

type TileId = 'atrasadas' | 'hoje' | 'caixa' | 'projetos'

/** Indicadores: valor, destino e texto do link. Os blocos "urgentes" e "preferencias" são tratados à parte. */
const TILE_ITEMS: Record<TileId, { to: string; cta: string; value: (s: TodaySummary) => number }> =
  {
    atrasadas: { to: '/tarefas', cta: 'Ver tarefas', value: (s) => s.overdue },
    hoje: { to: '/tarefas', cta: 'Ver tarefas', value: (s) => s.dueToday },
    caixa: { to: '/caixa-de-entrada', cta: 'Processar', value: (s) => s.inboxPending },
    projetos: { to: '/projetos', cta: 'Ver projetos', value: (s) => s.projectsActive },
  }

function isTileId(id: TodayWidgetId): id is TileId {
  return id in TILE_ITEMS
}

/** Um ícone por bloco, sempre ao lado do nome (ADR-091). */
const BLOCK_ICON: Record<TodayWidgetId, typeof Sun> = {
  atrasadas: TriangleAlert,
  hoje: Sun,
  caixa: Inbox,
  projetos: FolderKanban,
  musica: Music,
  urgentes: CircleAlert,
  habitos: Repeat,
  despesas: Wallet,
  folgas: CalendarOff,
  preferencias: Settings2,
}

/** Zero recua; tarefa atrasada chama. O texto do bloco diz o mesmo que a cor. */
function figureTone(id: TodayWidgetId, value: number): string {
  if (value === 0) return 'text-muted-foreground'
  return id === 'atrasadas' ? 'text-destructive' : ''
}

/** Blocos visíveis, na ordem escolhida pelo usuário. */
const blocks = computed(() =>
  layout.value
    .filter((item) => item.visible)
    .map((item) => {
      const tile = isTileId(item.id) ? TILE_ITEMS[item.id] : null
      return {
        id: item.id,
        width: item.width,
        tile: tile ? { ...tile, value: tile.value(summary.value) } : null,
      }
    }),
)

/** Com carregamento ou erro, só os blocos sem dados (preferências) continuam aparecendo. */
const showData = computed(() => work.ready && !work.error)

function move(id: TodayWidgetId, delta: -1 | 1): void {
  commitLayout(moveWidget(layout.value, id, delta))
}

function setVisible(id: TodayWidgetId, visible: boolean): void {
  commitLayout(setWidgetVisible(layout.value, id, visible))
}

function setWidth(id: TodayWidgetId, checked: boolean): void {
  const width: TodayWidth = checked ? 2 : 1
  commitLayout(setWidgetWidth(layout.value, id, width))
}

function restoreDefault(): void {
  commitLayout(DEFAULT_TODAY_LAYOUT.map((item) => ({ ...item })))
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
  <div class="space-y-8">
    <PageHeader :title="`${greeting}!`" :description="dateLabel">
      <template #actions>
        <RouterLink
          to="/colecoes?foto=1"
          :class="buttonVariants({ variant: 'outline', size: 'sm' })"
        >
          <Camera class="size-4" aria-hidden="true" />
          Cadastrar por foto
        </RouterLink>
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

    <div class="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
      <template v-for="block in blocks" :key="block.id">
        <Skeleton
          v-if="!work.ready && (block.tile || block.id === 'urgentes')"
          :count="1"
          :class="block.width === 2 ? 'col-span-2' : ''"
          :block-class="block.tile ? 'h-32' : 'h-40'"
        />
        <section
          v-else-if="block.tile && showData"
          :aria-labelledby="`hoje-${block.id}`"
          :class="[sectionClass, block.width === 2 ? 'col-span-2' : '']"
          :data-testid="`bloco-${block.id}`"
        >
          <h2
            :id="`hoje-${block.id}`"
            class="flex min-w-0 items-start gap-1.5 text-sm font-medium break-words"
          >
            <component
              :is="BLOCK_ICON[block.id]"
              class="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            {{ TODAY_WIDGET_LABEL[block.id] }}
          </h2>
          <p
            class="mt-2 font-display text-5xl font-bold tracking-tight tabular-nums"
            :class="figureTone(block.id, block.tile.value)"
            :data-testid="`widget-${block.id}`"
          >
            {{ block.tile.value }}
          </p>
          <RouterLink
            :to="block.tile.to"
            class="mt-1 inline-block py-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {{ block.tile.cta }}
          </RouterLink>
        </section>

        <section
          v-else-if="block.id === 'urgentes' && showData"
          aria-labelledby="hoje-urgentes"
          :class="[sectionClass, block.width === 2 ? 'col-span-2' : 'col-span-1']"
          class="space-y-3"
          data-testid="widget-urgentes"
        >
          <h2 id="hoje-urgentes" :class="sectionTitleClass">
            <component :is="BLOCK_ICON.urgentes" aria-hidden="true" />
            {{ TODAY_WIDGET_LABEL.urgentes }}
          </h2>
          <ul v-if="urgent.length" class="divide-y divide-border text-sm">
            <li
              v-for="task in urgent"
              :key="task.id"
              class="flex items-center justify-between gap-3 py-2.5"
            >
              <span class="min-w-0 truncate">{{ task.title }}</span>
              <span
                class="shrink-0 rounded-sm px-2 py-0.5 text-xs font-medium"
                :class="
                  dueStateOf(task, today) === 'overdue'
                    ? 'bg-destructive text-destructive-foreground'
                    : 'bg-accent text-accent-foreground'
                "
              >
                {{ dueStateOf(task, today) === 'overdue' ? 'Atrasada' : 'Hoje' }}
              </span>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">Nada atrasado nem para hoje.</p>
          <p v-if="work.invalidCount > 0" class="text-xs text-muted-foreground">
            {{ work.invalidCount }} item(ns) não puderam ser lidos e foram ignorados.
          </p>
        </section>

        <section
          v-else-if="block.id === 'musica'"
          aria-labelledby="hoje-musica"
          :class="[sectionClass, block.width === 2 ? 'col-span-2' : 'col-span-1']"
          class="space-y-3"
          data-testid="widget-musica"
        >
          <div class="flex items-center justify-between gap-4">
            <h2 id="hoje-musica" :class="sectionTitleClass">
              <component :is="BLOCK_ICON.musica" aria-hidden="true" />
              {{ TODAY_WIDGET_LABEL.musica }}
            </h2>
            <RouterLink to="/musica" :class="buttonVariants({ variant: 'ghost', size: 'sm' })">
              Abrir Música
            </RouterLink>
          </div>
          <template v-if="music.spotify?.connected && !music.spotify.issue">
            <p
              class="flex items-center gap-2 text-xs font-medium text-muted-foreground"
              data-testid="hoje-musica-estado"
            >
              <SpotifyIcon />
              <span class="sr-only">Spotify:</span>
              {{ SPOTIFY_STATE_LABEL[music.spotify.state] }}
            </p>
            <div v-if="music.spotify.track" class="flex items-start gap-3">
              <CoverImage
                :src="music.spotify.track.imageUrl"
                :label="`Capa de ${music.spotify.track.album ?? music.spotify.track.name}`"
                missing-label="Sem capa"
                class="size-16"
              />
              <p class="min-w-0 break-words text-sm">
                <a
                  v-if="music.spotify.track.url"
                  :href="music.spotify.track.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="font-medium underline underline-offset-4"
                  >{{ music.spotify.track.name
                  }}<span class="sr-only"> (abre no Spotify, em nova aba)</span></a
                >
                <span v-else class="font-medium">{{ music.spotify.track.name }}</span>
                <span class="mt-0.5 block text-muted-foreground">{{
                  music.spotify.track.artist
                }}</span>
              </p>
            </div>
            <p v-else class="text-sm text-muted-foreground">
              Nada tocando e sem histórico recente.
            </p>
            <Button
              v-if="showsControls(music.spotify)"
              variant="outline"
              size="sm"
              :disabled="music.spotifyBusy"
              @click="music.controlSpotify(primaryAction(music.spotify.state))"
            >
              <Pause
                v-if="primaryAction(music.spotify.state) === 'pause'"
                class="size-4"
                aria-hidden="true"
              />
              <Play v-else class="size-4" aria-hidden="true" />
              {{ primaryAction(music.spotify.state) === 'pause' ? 'Pausar' : 'Reproduzir' }}
            </Button>
          </template>
          <p v-else-if="music.spotify?.issue" class="text-sm text-destructive">
            {{ issueText(music.spotify.issue) }}
          </p>
          <p v-else-if="music.spotify" class="text-sm text-muted-foreground">
            Spotify não conectado. Conecte em Música para ver o que está tocando.
          </p>
          <p v-else-if="music.spotifyError" class="text-sm text-destructive">
            {{ music.spotifyError }}
          </p>
          <Skeleton v-else label="Carregando música…" :count="2" block-class="h-5" />
        </section>

        <section
          v-else-if="block.id === 'habitos'"
          aria-labelledby="hoje-habitos"
          :class="[sectionClass, block.width === 2 ? 'col-span-2' : 'col-span-1']"
          class="space-y-3"
          data-testid="widget-habitos"
        >
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 id="hoje-habitos" :class="sectionTitleClass">
              <component :is="BLOCK_ICON.habitos" aria-hidden="true" />
              {{ TODAY_WIDGET_LABEL.habitos }}
            </h2>
            <RouterLink to="/habitos" :class="buttonVariants({ variant: 'ghost', size: 'sm' })">
              Abrir Hábitos
            </RouterLink>
          </div>
          <HabitsWidget :today="today" />
        </section>

        <section
          v-else-if="block.id === 'despesas'"
          aria-labelledby="hoje-despesas"
          :class="[sectionClass, block.width === 2 ? 'col-span-2' : 'col-span-1']"
          class="space-y-3"
          data-testid="widget-despesas"
        >
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 id="hoje-despesas" :class="sectionTitleClass">
              <component :is="BLOCK_ICON.despesas" aria-hidden="true" />
              {{ TODAY_WIDGET_LABEL.despesas }}
            </h2>
            <RouterLink to="/financas" :class="buttonVariants({ variant: 'ghost', size: 'sm' })">
              Abrir Finanças
            </RouterLink>
          </div>
          <ExpensesWidget :month="month" />
        </section>

        <section
          v-else-if="block.id === 'folgas'"
          aria-labelledby="hoje-folgas"
          :class="[sectionClass, block.width === 2 ? 'col-span-2' : 'col-span-1']"
          class="space-y-3"
          data-testid="widget-folgas"
        >
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 id="hoje-folgas" :class="sectionTitleClass">
              <component :is="BLOCK_ICON.folgas" aria-hidden="true" />
              {{ TODAY_WIDGET_LABEL.folgas }}
            </h2>
            <RouterLink to="/folgas" :class="buttonVariants({ variant: 'ghost', size: 'sm' })">
              Abrir Folgas
            </RouterLink>
          </div>
          <ScheduleWidget :today="today" />
        </section>

        <section
          v-else-if="block.id === 'preferencias'"
          aria-labelledby="prefs-titulo"
          :class="[sectionClass, block.width === 2 ? 'col-span-2' : 'col-span-1']"
          class="space-y-3"
          data-testid="widget-preferencias"
        >
          <div class="flex items-center justify-between gap-4">
            <h2 id="prefs-titulo" :class="sectionTitleClass">
              <component :is="BLOCK_ICON.preferencias" aria-hidden="true" />
              {{ TODAY_WIDGET_LABEL.preferencias }}
            </h2>
            <RouterLink
              to="/configuracoes"
              :class="buttonVariants({ variant: 'ghost', size: 'sm' })"
            >
              Alterar
            </RouterLink>
          </div>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <template v-for="row in preferenceRows" :key="row.label">
              <dt class="text-muted-foreground">{{ row.label }}</dt>
              <dd class="font-medium">{{ row.value }}</dd>
            </template>
          </dl>
        </section>
      </template>
    </div>

    <details class="text-sm">
      <summary
        :class="buttonVariants({ variant: 'outline', size: 'sm' })"
        class="w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden"
      >
        <SlidersHorizontal class="size-4" aria-hidden="true" />
        Personalizar o Hoje
      </summary>
      <div class="mt-4 space-y-4 rounded-lg bg-muted p-4 sm:p-5">
        <p class="text-sm text-muted-foreground">
          Escolha os blocos e a ordem. A disposição fica salva na sua conta.
        </p>
        <ol class="divide-y divide-border" aria-label="Blocos do Hoje">
          <li
            v-for="(item, index) in layout"
            :key="item.id"
            class="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <div class="flex flex-wrap items-center gap-3">
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :checked="item.visible"
                  @change="setVisible(item.id, ($event.target as HTMLInputElement).checked)"
                />
                <span>{{ TODAY_WIDGET_LABEL[item.id] }}</span>
              </label>
              <label class="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :checked="item.width === 2"
                  @change="setWidth(item.id, ($event.target as HTMLInputElement).checked)"
                />
                <span>Largura dupla</span>
              </label>
            </div>
            <div class="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                :disabled="index === 0"
                :aria-label="`Subir ${TODAY_WIDGET_LABEL[item.id]}`"
                @click="move(item.id, -1)"
              >
                <ArrowUp class="size-4" aria-hidden="true" />
                Subir
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :disabled="index === layout.length - 1"
                :aria-label="`Descer ${TODAY_WIDGET_LABEL[item.id]}`"
                @click="move(item.id, 1)"
              >
                <ArrowDown class="size-4" aria-hidden="true" />
                Descer
              </Button>
            </div>
          </li>
        </ol>
        <Button variant="outline" size="sm" @click="restoreDefault">Restaurar padrão</Button>
      </div>
    </details>
  </div>
</template>
