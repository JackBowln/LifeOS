<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/core/auth/auth.store'
import { SpaceApiError, spacesApi } from '@/core/spaces/spaces.api'
import { browserStorage, countUnsavedDrafts } from '@/core/notes/note-recovery'
import { outbox } from '@/core/offline/outbox'
import { linkableProviders, MIN_PASSWORD_LENGTH } from '@/core/auth/provider-links'
import { useConfirmStore } from '@/core/ui/confirm.store'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

const auth = useAuthStore()
const confirm = useConfirmStore()
const router = useRouter()
const feedback = ref<string | null>(null)
const error = ref<string | null>(null)

const isUnavailable = computed(() => auth.gate === 'unavailable')
const links = computed(() => linkableProviders(auth.user?.providerIds ?? []))
const newPassword = ref('')
onMounted(() => {
  if (links.value.google) auth.prepareGoogle()
})

async function linkGoogle(): Promise<void> {
  feedback.value = null
  if (await auth.linkGoogle()) feedback.value = 'Google ligado à sua conta.'
}

async function addPassword(): Promise<void> {
  feedback.value = null
  error.value = null
  if (newPassword.value.length < MIN_PASSWORD_LENGTH) {
    error.value = `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
    return
  }
  if (await auth.addPassword(newPassword.value)) {
    newPassword.value = ''
    feedback.value = 'Senha definida. Agora você também pode entrar com e-mail.'
  }
}

async function goToLogin(): Promise<void> {
  await router.replace('/entrar')
}

async function resend(): Promise<void> {
  feedback.value = null
  if (await auth.resendVerification()) feedback.value = 'Enviamos um novo e-mail de confirmação.'
}

async function refresh(): Promise<void> {
  feedback.value = null
  if (await auth.refreshVerification()) {
    feedback.value = auth.emailVerified
      ? 'E-mail confirmado. Já podemos liberar convites para você.'
      : 'Ainda não recebemos a confirmação. Confira sua caixa de entrada.'
  }
}

/** O que ainda não chegou à conta (notas e fila sem conexão) é apagado ao sair: avisa antes. */
async function confirmDiscardDrafts(): Promise<boolean> {
  const uid = auth.user?.uid ?? ''
  const pending = countUnsavedDrafts(browserStorage(), uid) + outbox.count(uid)
  if (pending === 0) return true
  return confirm.ask({
    title: 'Sair mesmo assim?',
    text: `Há ${pending} ${pending === 1 ? 'alteração' : 'alterações'} neste dispositivo que ainda não ${pending === 1 ? 'chegou' : 'chegaram'} à conta. Ao sair, ${pending === 1 ? 'ela é apagada' : 'elas são apagadas'}.`,
    action: 'Sair e apagar',
    destructive: true,
  })
}

async function signOut(): Promise<void> {
  if (!(await confirmDiscardDrafts())) return
  if (await auth.signOut()) await goToLogin()
}

async function revokeEverywhere(): Promise<void> {
  feedback.value = null
  error.value = null
  if (!(await confirmDiscardDrafts())) return
  const accepted = await confirm.ask({
    title: 'Encerrar sessões em todos os dispositivos?',
    text: 'Você sai da conta em todos eles, inclusive neste, e precisará entrar de novo.',
    action: 'Encerrar sessões',
    destructive: true,
  })
  if (!accepted) return
  try {
    await spacesApi.revokeMySessions()
  } catch (cause) {
    error.value =
      cause instanceof SpaceApiError ? cause.message : 'Não foi possível encerrar as sessões agora.'
    return
  }
  if (await auth.signOut()) await goToLogin()
}
</script>

<template>
  <section aria-labelledby="conta" :class="sectionClass" class="space-y-4">
    <h2 id="conta" :class="sectionTitleClass">Conta</h2>

    <p v-if="isUnavailable" role="status" class="text-sm text-muted-foreground">
      Contas não estão disponíveis neste modo. Configure o Firebase para usar login.
    </p>

    <template v-else-if="auth.user">
      <dl class="grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
        <dt class="text-muted-foreground">E-mail</dt>
        <dd class="break-all">{{ auth.user.email }}</dd>
        <dt class="text-muted-foreground">Confirmação</dt>
        <dd>{{ auth.emailVerified ? 'Confirmado' : 'Pendente' }}</dd>
      </dl>

      <div v-if="!auth.emailVerified" class="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" :disabled="auth.isBusy" @click="resend">
          Reenviar e-mail de confirmação
        </Button>
        <Button variant="outline" size="sm" :disabled="auth.isBusy" @click="refresh">
          Já confirmei o e-mail
        </Button>
      </div>

      <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
      <p v-if="auth.actionError || error" role="alert" class="text-sm text-destructive">
        {{ auth.actionError || error }}
      </p>

      <div v-if="links.google || links.password" class="space-y-3 border-t border-border pt-4">
        <h3 class="text-sm font-semibold">Formas de entrar</h3>
        <p class="text-sm text-muted-foreground">
          Google: {{ links.google ? 'não ligado' : 'ligado' }} · E-mail e senha:
          {{ links.password ? 'não definido' : 'ativo' }}
        </p>
        <Button
          v-if="links.google"
          variant="outline"
          size="sm"
          :disabled="auth.isBusy"
          @click="linkGoogle"
        >
          Ligar conta Google
        </Button>
        <form
          v-if="links.password"
          class="flex flex-col gap-2 sm:flex-row sm:items-end"
          @submit.prevent="addPassword"
        >
          <div class="space-y-1">
            <label for="nova-senha" class="text-sm font-medium"
              >Definir senha para entrar com e-mail</label
            >
            <input
              id="nova-senha"
              v-model="newPassword"
              type="password"
              autocomplete="new-password"
              :minlength="MIN_PASSWORD_LENGTH"
              :class="fieldClass"
            />
          </div>
          <Button type="submit" size="sm" :busy="auth.isBusy">Definir senha</Button>
        </form>
        <p class="text-xs text-muted-foreground">
          Não unimos contas automaticamente: se o Google ou o e-mail já estiver em outra conta, a
          operação é recusada.
        </p>
      </div>

      <div class="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button variant="outline" :disabled="auth.isBusy" @click="signOut">Sair da conta</Button>
        <Button
          variant="ghost"
          class="h-auto! min-h-10 py-2 whitespace-normal!"
          :disabled="auth.isBusy"
          @click="revokeEverywhere"
        >
          Encerrar sessões em todos os dispositivos
        </Button>
      </div>
    </template>
  </section>
</template>
