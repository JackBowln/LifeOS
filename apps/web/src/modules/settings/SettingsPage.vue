<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  ArrowLeft,
  Bot,
  CalendarHeart,
  ChevronRight,
  Globe,
  Keyboard,
  Mail,
  Palette,
  Plug,
  Star,
  UserRound,
  WifiOff,
} from 'lucide-vue-next'
import type { ThemePreference, WeekStart } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import { COUNTRY_LABEL } from '@/core/calendar/holidays'
import { deviceCopyOwner } from '@/core/offline/device-copy'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useFavoritesStore } from '@/core/ui/favorites.store'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import AccountDataSection from './AccountDataSection.vue'
import AccountSection from './AccountSection.vue'
import EmailsSection from './EmailsSection.vue'
import HolidaysSection from './HolidaysSection.vue'
import IntegrationsSection from './IntegrationsSection.vue'
import McpSection from './McpSection.vue'
import OfflineSection from './OfflineSection.vue'

const auth = useAuthStore()
const preferences = usePreferencesStore()
const favorites = useFavoritesStore()

const themeOptions: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Automático (seguir o sistema)' },
]

const weekOptions: { value: WeekStart; label: string }[] = [
  { value: 'monday', label: 'Segunda-feira' },
  { value: 'sunday', label: 'Domingo' },
]

const timeZoneOptions = [
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Madrid',
  'America/Sao_Paulo',
  'America/New_York',
  'UTC',
]

const currencyOptions = ['EUR', 'BRL', 'USD', 'GBP']

const timeZoneChoices = computed(() =>
  timeZoneOptions.includes(preferences.prefs.timeZone)
    ? timeZoneOptions
    : [preferences.prefs.timeZone, ...timeZoneOptions],
)
const holidaySummary = computed(() => {
  const { countries, local } = preferences.prefs.holidays
  const parts = countries.map((country) => COUNTRY_LABEL[country])
  if (local.length > 0)
    parts.push(`${local.length} ${local.length === 1 ? 'municipal' : 'municipais'}`)
  return parts.join(', ') || 'Desligados'
})

/** O grupo aberto vive no endereço: o voltar do navegador leva à lista. */
const groups = computed(() => [
  {
    id: 'conta',
    label: 'Conta',
    icon: UserRound,
    summary: auth.user?.email ?? 'Indisponível neste modo',
  },
  {
    id: 'aparencia',
    label: 'Aparência',
    icon: Palette,
    summary: `Tema: ${themeOptions.find(({ value }) => value === preferences.prefs.theme)?.label}`,
  },
  {
    id: 'navegacao',
    label: 'Navegação',
    icon: Star,
    summary: `Telas favoritas: ${favorites.ids.length}`,
  },
  {
    id: 'regiao',
    label: 'Região e formatos',
    icon: Globe,
    summary: `${preferences.prefs.timeZone}, ${preferences.prefs.currency}`,
  },
  {
    id: 'feriados',
    label: 'Feriados',
    icon: CalendarHeart,
    summary: holidaySummary.value,
  },
  {
    id: 'conexoes',
    label: 'Conexões',
    icon: Plug,
    summary: 'Suas contas em outros serviços e o que está disponível',
  },
  ...(auth.user && env.mcp
    ? [
        {
          id: 'assistentes',
          label: 'Assistentes de IA',
          icon: Bot,
          summary: 'O que o Claude pode ver e fazer no LifeOS',
        },
      ]
    : []),
  ...(auth.user
    ? [
        {
          id: 'emails',
          label: 'E-mails',
          icon: Mail,
          summary: 'O que você aceita receber por e-mail',
        },
        {
          id: 'sem-conexao',
          label: 'Uso sem conexão',
          icon: WifiOff,
          summary: `Cópia neste aparelho: ${deviceCopyOwner() ? 'ligada' : 'desligada'}`,
        },
      ]
    : []),
  {
    id: 'atalhos',
    label: 'Atalhos de teclado',
    icon: Keyboard,
    summary: preferences.prefs.shortcutsEnabled ? 'Ligados' : 'Desligados',
  },
])
const route = useRoute()
const group = computed(() => groups.value.find(({ id }) => id === route.query.grupo)?.id)

// O link tocado some da tela: o foco segue para o voltar e, na volta, para o grupo de onde veio.
watch(group, async (current, previous) => {
  await nextTick()
  document.getElementById(current ? 'voltar-configuracoes' : `grupo-${previous}`)?.focus()
})
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Configurações"
      description="Conta, aparência e conexões. As mudanças são salvas na hora."
    />

    <nav v-if="!group" aria-label="Grupos de configurações">
      <ul :class="ruledListClass">
        <li v-for="item in groups" :key="item.id">
          <RouterLink
            :id="`grupo-${item.id}`"
            :to="{ query: { grupo: item.id } }"
            class="flex min-h-14 items-center gap-3 py-2 hover:bg-accent hover:text-accent-foreground"
          >
            <component :is="item.icon" class="size-5 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              <span class="block font-medium">{{ item.label }}</span>
              <span class="block text-sm text-muted-foreground wrap-anywhere">{{
                item.summary
              }}</span>
            </span>
            <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </RouterLink>
        </li>
      </ul>
    </nav>

    <template v-else>
      <RouterLink
        id="voltar-configuracoes"
        :to="{ query: {} }"
        class="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline"
      >
        <ArrowLeft class="size-4" aria-hidden="true" />Todas as configurações
      </RouterLink>

      <template v-if="group === 'conta'">
        <AccountSection />
        <AccountDataSection v-if="auth.user" />
      </template>
      <EmailsSection v-else-if="group === 'emails'" />
      <McpSection v-else-if="group === 'assistentes'" />
      <OfflineSection v-else-if="group === 'sem-conexao'" />
      <HolidaysSection v-else-if="group === 'feriados'" />
      <IntegrationsSection v-else-if="group === 'conexoes'" />

      <section
        v-else-if="group === 'aparencia'"
        aria-labelledby="aparencia"
        :class="sectionClass"
        class="space-y-4"
      >
        <h2 id="aparencia" :class="sectionTitleClass">Aparência</h2>
        <fieldset class="space-y-2">
          <legend class="text-sm font-medium">Tema</legend>
          <div class="grid gap-2 sm:grid-cols-3">
            <label
              v-for="option in themeOptions"
              :key="option.value"
              class="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input px-3 text-sm has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="theme"
                class="size-4 accent-primary"
                :value="option.value"
                :checked="preferences.prefs.theme === option.value"
                @change="preferences.update({ theme: option.value })"
              />
              {{ option.label }}
            </label>
          </div>
        </fieldset>
      </section>

      <section
        v-else-if="group === 'navegacao'"
        aria-labelledby="navegacao"
        :class="sectionClass"
        class="space-y-3"
      >
        <h2 id="navegacao" :class="sectionTitleClass">Navegação</h2>
        <p class="text-sm text-muted-foreground">
          Escolha as telas que ficam a um toque: na barra do celular e no topo do menu lateral.
        </p>
        <Button variant="outline" @click="favorites.editorOpen = true">Editar favoritas</Button>
      </section>

      <section
        v-else-if="group === 'regiao'"
        aria-labelledby="regiao"
        :class="sectionClass"
        class="space-y-4"
      >
        <h2 id="regiao" :class="sectionTitleClass">Região e formatos</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <label for="idioma" class="text-sm font-medium">Idioma</label>
            <select
              id="idioma"
              class="h-10 w-full rounded-md border border-input bg-muted px-3 text-sm"
              disabled
            >
              <option>Português (Brasil)</option>
            </select>
            <p class="text-xs text-muted-foreground">
              Outros idiomas serão avaliados depois do lançamento.
            </p>
          </div>

          <div class="space-y-1.5">
            <label for="fuso" class="text-sm font-medium">Fuso horário</label>
            <select
              id="fuso"
              :class="fieldClass"
              :value="preferences.prefs.timeZone"
              @change="preferences.update({ timeZone: ($event.target as HTMLSelectElement).value })"
            >
              <option v-for="zone in timeZoneChoices" :key="zone" :value="zone">{{ zone }}</option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label for="moeda" class="text-sm font-medium">Moeda padrão</label>
            <select
              id="moeda"
              :class="fieldClass"
              :value="preferences.prefs.currency"
              @change="preferences.update({ currency: ($event.target as HTMLSelectElement).value })"
            >
              <option v-for="code in currencyOptions" :key="code" :value="code">{{ code }}</option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label for="semana" class="text-sm font-medium">Primeiro dia da semana</label>
            <select
              id="semana"
              :class="fieldClass"
              :value="preferences.prefs.firstDayOfWeek"
              @change="
                preferences.update({
                  firstDayOfWeek: ($event.target as HTMLSelectElement).value as WeekStart,
                })
              "
            >
              <option v-for="option in weekOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>
        </div>
      </section>

      <section
        v-else-if="group === 'atalhos'"
        aria-labelledby="atalhos"
        :class="sectionClass"
        class="space-y-4"
      >
        <h2 id="atalhos" :class="sectionTitleClass">Atalhos de teclado</h2>
        <label class="flex cursor-pointer items-start justify-between gap-4">
          <span class="space-y-1">
            <span class="block text-sm font-medium">Ativar atalhos (Ctrl/⌘ + K para buscar)</span>
            <span class="block text-sm text-muted-foreground">
              Desative se algum atalho conflitar com um leitor de tela ou outro programa.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="mt-1 size-5 accent-primary"
            :checked="preferences.prefs.shortcutsEnabled"
            @change="
              preferences.update({ shortcutsEnabled: ($event.target as HTMLInputElement).checked })
            "
          />
        </label>
      </section>
    </template>
  </div>
</template>
