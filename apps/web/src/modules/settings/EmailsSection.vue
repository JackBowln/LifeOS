<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import {
  loadEmailChoices,
  saveEmailChoices,
  type EmailChoices,
} from '@/core/preferences/email-preferences'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Consentimento por tipo de e-mail (ADR-145). A tela só mostra o que a conta confirmou ter gravado. */
const auth = useAuthStore()
const preferences = usePreferencesStore()
const choices = ref<EmailChoices | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const feedback = ref<string | null>(null)

async function load(): Promise<void> {
  if (!auth.user) return
  try {
    choices.value = await loadEmailChoices(auth.user.uid)
  } catch {
    error.value = 'Não foi possível carregar suas escolhas agora. Abra esta tela de novo.'
  }
}
void load()

async function save(patch: Partial<EmailChoices>, control: EventTarget | null): Promise<void> {
  if (!auth.user || !choices.value || busy.value) return
  busy.value = true
  error.value = null
  feedback.value = null
  const next = { ...choices.value, ...patch }
  try {
    // Sem rede, a gravação ficaria pendente sem avisar, e a pessoa acharia que já desligou.
    if (!navigator.onLine) throw new Error('offline')
    await saveEmailChoices(auth.user.uid, next)
    choices.value = next
    feedback.value = 'Escolha salva.'
  } catch {
    error.value = 'A mudança não foi salva. Verifique a internet e tente de novo.'
    // O valor ligado não mudou, então o Vue não desfaz sozinho o que o navegador marcou.
    if (control instanceof HTMLInputElement) control.checked = !control.checked
    if (control instanceof HTMLSelectElement) control.value = String(choices.value.digestHour)
  } finally {
    busy.value = false
  }
}

const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`
</script>

<template>
  <section aria-labelledby="emails" :class="sectionClass" class="space-y-6">
    <div class="space-y-1">
      <h2 id="emails" :class="sectionTitleClass">E-mails</h2>
      <p class="text-sm text-muted-foreground">
        Só chega o que você ligar aqui. Vai para {{ auth.user?.email }}.
      </p>
    </div>

    <p v-if="!auth.emailVerified" class="text-sm">
      Seu e-mail ainda não foi confirmado, e nada é enviado antes disso. Confirme em
      <RouterLink :to="{ query: { grupo: 'conta' } }" class="underline underline-offset-4"
        >Conta</RouterLink
      >.
    </p>

    <template v-if="choices">
      <div v-if="env.email" class="space-y-3">
        <label class="flex min-h-11 cursor-pointer items-start justify-between gap-4">
          <span class="space-y-1">
            <span class="block text-sm font-medium">Resumo diário</span>
            <span id="resumo-ajuda" class="block text-sm text-muted-foreground">
              Quantas tarefas estão atrasadas, vencem hoje ou amanhã, e quantos documentos estão
              vencendo. Sem títulos. Em dia sem nada, não há e-mail.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="mt-1 size-5 shrink-0 accent-primary"
            aria-label="Resumo diário"
            aria-describedby="resumo-ajuda"
            :checked="choices.digest"
            :disabled="busy"
            @change="save({ digest: ($event.target as HTMLInputElement).checked }, $event.target)"
          />
        </label>
        <div v-if="choices.digest" class="max-w-60 space-y-1">
          <label for="resumo-hora" class="text-sm font-medium">Horário do resumo</label>
          <select
            id="resumo-hora"
            :class="fieldClass"
            :value="choices.digestHour"
            :disabled="busy"
            @change="
              save(
                { digestHour: Number(($event.target as HTMLSelectElement).value) },
                $event.target,
              )
            "
          >
            <option v-for="(_, hour) in 24" :key="hour" :value="hour">{{ hourLabel(hour) }}</option>
          </select>
          <p class="text-xs text-muted-foreground">Fuso: {{ preferences.prefs.timeZone }}.</p>
        </div>
      </div>
      <p v-else class="text-sm text-muted-foreground">
        O resumo diário ainda não está disponível nesta versão.
      </p>

      <label class="flex min-h-11 cursor-pointer items-start justify-between gap-4">
        <span class="space-y-1">
          <span class="block text-sm font-medium">Cardápio da Casa</span>
          <span id="cardapio-ajuda" class="block text-sm text-muted-foreground">
            Quando alguém de um espaço seu envia o cardápio da semana por e-mail.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          class="mt-1 size-5 shrink-0 accent-primary"
          aria-label="Cardápio da Casa"
          aria-describedby="cardapio-ajuda"
          :checked="choices.casaMenu"
          :disabled="busy"
          @change="save({ casaMenu: ($event.target as HTMLInputElement).checked }, $event.target)"
        />
      </label>
    </template>
    <Skeleton v-else-if="!error" label="Carregando suas escolhas…" />

    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
    <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
  </section>
</template>
