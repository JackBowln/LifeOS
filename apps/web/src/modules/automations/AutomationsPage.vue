<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import { useApplicationsStore } from '@/core/career/applications.store'
import { useApplicationsData } from '@/core/career/useApplicationsData'
import { useHabitReminders } from '@/core/habits/useHabitReminders'
import { financeBudgetUsage, monthOf } from '@/core/finance/finance.logic'
import { useFinanceStore } from '@/core/finance/finance.store'
import { useFinanceData } from '@/core/finance/useFinanceData'
import { todayIn } from '@/core/work/work.logic'
import { evaluateRules, type AlertContext } from '@/core/automations/alert-rules'
import { env } from '@/core/config/env'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

useWorkspaceData()
useOrganizationData()
useApplicationsData()
const work = useWorkStore()
const organization = useOrganizationStore()
const applications = useApplicationsStore()
const spaces = useSpacesStore()
watch(
  () => spaces.activeSpace?.id,
  () => organization.loadWarranties(),
  { immediate: true },
)
const preferences = usePreferencesStore()
const { due: habitReminders } = useHabitReminders()
const finance = useFinanceStore()
const today = () => todayIn(preferences.prefs.timeZone || env.defaultTimeZone)
useFinanceData(() => monthOf(today()))

/** Avisos são recalculados quando os dados mudam; não há envio nem registro de execução. */
const reports = computed(() => {
  const context: AlertContext = {
    now: new Date(),
    today: today(),
    tasks: work.tasks,
    projects: work.projects,
    inboxItems: work.inboxItems,
    documents: organization.documents,
    warrantyItems: organization.warrantyItems,
    applications: applications.applications,
    habitReminders: habitReminders.value,
    recurring: finance.recurring ?? [],
    budgets: financeBudgetUsage(finance.transactions, finance.budgets ?? [], monthOf(today())),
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
  <div class="space-y-6">
    <PageHeader
      title="Automações e avisos"
      description="Avisos calculados a partir dos seus registros, como tarefas, projetos e finanças."
    />

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <Skeleton v-else-if="work.loading" label="Carregando seus dados…" />

    <section v-else aria-labelledby="central-avisos" :class="sectionClass" class="space-y-4">
      <h2 id="central-avisos" :class="sectionTitleClass">Central de avisos</h2>
      <p v-if="centre.length === 0" :class="emptyClass">Nenhum aviso agora.</p>
      <section
        v-for="group in centre"
        :key="group.id"
        :aria-labelledby="`aviso-${group.id}`"
        class="space-y-2"
      >
        <h3 :id="`aviso-${group.id}`" class="text-sm font-semibold">
          {{ group.title }} ({{ group.items.length }})
        </h3>
        <ul :class="ruledListClass" class="text-sm">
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

    <section aria-labelledby="regras-avisos" :class="sectionClass" class="space-y-3">
      <h2 id="regras-avisos" :class="sectionTitleClass">Regras</h2>
      <p class="text-sm text-muted-foreground">
        Desative as regras que não quiser ver. A escolha fica salva na sua conta.
      </p>
      <ul :class="ruledListClass">
        <li
          v-for="report in reports"
          :key="report.id"
          class="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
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
        O resumo diário por e-mail respeita as regras de tarefas e documentos. Ligue em
        <RouterLink to="/configuracoes?grupo=emails" class="underline underline-offset-4"
          >Configurações, em E-mails</RouterLink
        >. Notificação no celular ainda não existe.
      </p>
    </section>
  </div>
</template>
