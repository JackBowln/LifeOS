<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import { useApplicationsStore } from '@/core/career/applications.store'
import { useApplicationsData } from '@/core/career/useApplicationsData'
import { todayIn } from '@/core/work/work.logic'
import { evaluateRules, type AlertContext } from '@/core/automations/alert-rules'
import { env } from '@/core/config/env'
import PageHeader from '@/shared/ui/PageHeader.vue'

useWorkspaceData()
useOrganizationData()
useApplicationsData()
const work = useWorkStore()
const organization = useOrganizationStore()
const applications = useApplicationsStore()
const preferences = usePreferencesStore()

/** Avisos são recalculados quando os dados mudam; não há envio nem registro de execução. */
const reports = computed(() => {
  const context: AlertContext = {
    now: new Date(),
    today: todayIn(preferences.prefs.timeZone || env.defaultTimeZone),
    tasks: work.tasks,
    projects: work.projects,
    inboxItems: work.inboxItems,
    documents: organization.documents,
    applications: applications.applications,
  }
  return evaluateRules(context, preferences.prefs.disabledAlertRules)
})

const centre = computed(() =>
  reports.value.filter((report) => report.enabled && report.items.length > 0),
)

function setEnabled(ruleId: string, enabled: boolean): void {
  const others = preferences.prefs.disabledAlertRules.filter((id) => id !== ruleId)
  preferences.update({ disabledAlertRules: enabled ? others : [...others, ruleId] })
}
</script>

<template>
  <div class="space-y-8">
    <PageHeader
      title="Automações e avisos"
      description="Avisos calculados a partir das suas tarefas, projetos e caixa de entrada. Nada sai do app."
    />

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <p v-else-if="work.loading" role="status" class="text-sm text-muted-foreground">
      Carregando seus dados…
    </p>

    <section v-else aria-labelledby="central-avisos" class="space-y-4">
      <h2 id="central-avisos" class="text-base font-semibold">Central de avisos</h2>
      <p
        v-if="centre.length === 0"
        class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
      >
        Nenhum aviso agora.
      </p>
      <section
        v-for="group in centre"
        :key="group.id"
        :aria-labelledby="`aviso-${group.id}`"
        class="space-y-2 rounded-lg border border-border bg-card p-4"
      >
        <h3 :id="`aviso-${group.id}`" class="text-sm font-semibold">
          {{ group.title }} ({{ group.items.length }})
        </h3>
        <ul class="divide-y divide-border text-sm">
          <li
            v-for="item in group.items"
            :key="item.key"
            class="flex flex-wrap items-center justify-between gap-3 py-2"
          >
            <span class="min-w-0 break-words"
              >{{ item.title }}
              <span class="text-xs text-muted-foreground">· {{ item.detail }}</span></span
            >
            <RouterLink
              :to="item.href"
              class="shrink-0 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >Abrir</RouterLink
            >
          </li>
        </ul>
      </section>
    </section>

    <section aria-labelledby="regras-avisos" class="space-y-3">
      <h2 id="regras-avisos" class="text-base font-semibold">Regras</h2>
      <p class="text-sm text-muted-foreground">
        Desative as regras que não quiser ver. A escolha fica salva na sua conta.
      </p>
      <ul class="divide-y divide-border rounded-lg border border-border bg-card">
        <li
          v-for="report in reports"
          :key="report.id"
          class="flex flex-wrap items-center justify-between gap-3 p-4"
        >
          <div class="min-w-0">
            <p class="font-medium">{{ report.title }}</p>
            <p class="text-xs text-muted-foreground">{{ report.description }}</p>
          </div>
          <label class="flex shrink-0 items-center gap-2 text-sm">
            <input
              type="checkbox"
              :checked="report.enabled"
              :aria-label="`Ativar ${report.title}`"
              @change="setEnabled(report.id, ($event.target as HTMLInputElement).checked)"
            />
            <span>{{ report.enabled ? 'Ativa' : 'Desativada' }}</span>
          </label>
        </li>
      </ul>
      <p class="text-xs text-muted-foreground">
        Envio por e-mail e notificação no celular aguardam configuração. Veja Configurações ›
        Integrações.
      </p>
    </section>
  </div>
</template>
