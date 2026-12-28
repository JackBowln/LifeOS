<script setup lang="ts">
import { ref } from 'vue'
import { ConnectICloudInputSchema } from '@lifeos/contracts'
import { IntegrationApiError, connectICloud } from '@/core/integrations/integrations.api'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** iCloud (ADR-143): e-mail e senha de app. A senha sai da memória da tela assim que é enviada. */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ connected: [] }>()
const shown = ref(props.open)
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

async function submit(): Promise<void> {
  const input = ConnectICloudInputSchema.safeParse({
    email: email.value.trim(),
    password: password.value,
  })
  error.value = input.error?.issues[0]?.message ?? null
  if (!input.success) return
  password.value = ''
  busy.value = true
  try {
    await connectICloud(input.data)
    emit('connected')
  } catch (caught) {
    error.value =
      caught instanceof IntegrationApiError ? caught.message : 'Não foi possível conectar agora.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Button v-if="!shown" size="sm" @click="shown = true">Conectar iCloud</Button>
  <form v-else class="space-y-3" novalidate @submit.prevent="submit">
    <p class="text-xs text-muted-foreground">
      Crie uma senha de app em
      <a
        href="https://account.apple.com"
        target="_blank"
        rel="noopener noreferrer"
        class="underline underline-offset-4"
        >account.apple.com</a
      >, em “Início de sessão e segurança”. Não use a sua senha da Apple.
    </p>
    <p class="text-xs text-muted-foreground">
      A senha de app também dá acesso ao e-mail e aos contatos do iCloud. O LifeOS lê só o
      calendário e guarda a senha cifrada no servidor.
    </p>
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="icloud-email" class="text-sm font-medium">E-mail da conta Apple</label>
        <input
          id="icloud-email"
          v-model="email"
          type="email"
          maxlength="120"
          autocomplete="off"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="icloud-senha" class="text-sm font-medium">Senha de app</label>
        <input
          id="icloud-senha"
          v-model="password"
          type="password"
          maxlength="40"
          autocomplete="off"
          placeholder="xxxx-xxxx-xxxx-xxxx"
          :class="fieldClass"
        />
      </div>
    </div>
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
    <Button type="submit" size="sm" :busy="busy">
      {{ busy ? 'Conferindo no iCloud…' : 'Conectar iCloud' }}
    </Button>
  </form>
</template>
