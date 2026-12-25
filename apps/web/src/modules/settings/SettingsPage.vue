<script setup lang="ts">
import { computed } from 'vue'
import type { ThemePreference, WeekStart } from '@lifeos/contracts'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useFavoritesStore } from '@/core/ui/favorites.store'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import AccountSection from './AccountSection.vue'
import IntegrationsSection from './IntegrationsSection.vue'
import OfflineSection from './OfflineSection.vue'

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
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Configurações"
      description="Preferências deste dispositivo. Salvas automaticamente."
    />

    <form class="space-y-6" @submit.prevent>
      <AccountSection />

      <OfflineSection />

      <section aria-labelledby="aparencia" :class="sectionClass" class="space-y-4">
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

      <section aria-labelledby="navegacao" :class="sectionClass" class="space-y-3">
        <h2 id="navegacao" :class="sectionTitleClass">Navegação</h2>
        <p class="text-sm text-muted-foreground">
          Escolha as telas que ficam a um toque: na barra do celular e no topo do menu lateral.
        </p>
        <Button variant="outline" @click="favorites.editorOpen = true">Editar favoritas</Button>
      </section>

      <section aria-labelledby="regiao" :class="sectionClass" class="space-y-4">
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

      <section aria-labelledby="atalhos" :class="sectionClass" class="space-y-4">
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
    </form>

    <IntegrationsSection />
  </div>
</template>
