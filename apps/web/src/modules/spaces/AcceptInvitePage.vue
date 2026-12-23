<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/core/auth/auth.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { SpaceApiError, spacesApi } from '@/core/spaces/spaces.api'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { sectionClass } from '@/shared/ui/section.variants'

const route = useRoute()
const auth = useAuthStore()
const spaces = useSpacesStore()

const status = ref<'loading' | 'done' | 'error'>('loading')
const message = ref('')
const workspaceId = ref<string | null>(null)
const needsVerification = ref(false)
const resent = ref(false)

async function accept(): Promise<void> {
  status.value = 'loading'
  needsVerification.value = false
  try {
    const token = String(route.params.token ?? '')
    const result = await spacesApi.acceptInvite(token)
    workspaceId.value = result.workspaceId
    spaces.setActive(result.workspaceId)
    status.value = 'done'
    message.value = result.alreadyMember
      ? 'Você já faz parte deste espaço. Ele está selecionado.'
      : 'Convite aceito. O espaço já está selecionado para você.'
    if (result.casaLinked) message.value += ' Sua conta foi vinculada ao seu cadastro na Casa.'
  } catch (error) {
    status.value = 'error'
    needsVerification.value =
      error instanceof SpaceApiError && error.code === 'invite.email_unverified'
    message.value =
      error instanceof SpaceApiError ? error.message : 'Não foi possível aceitar o convite.'
  }
}

/** Atualiza a confirmação do e-mail (token novo) e tenta aceitar de novo. */
async function confirmAndRetry(): Promise<void> {
  if (await auth.refreshVerification()) await accept()
}

async function resendConfirmation(): Promise<void> {
  resent.value = (await auth.resendVerification()) === true
}

onMounted(accept)
</script>

<template>
  <div class="space-y-10">
    <PageHeader title="Convite" description="Aceitar acesso a um espaço compartilhado." />

    <section :class="sectionClass" class="space-y-4" aria-live="polite">
      <p v-if="status === 'loading'" class="text-sm text-muted-foreground">
        Verificando o convite…
      </p>
      <p v-else-if="status === 'done'" role="status" class="text-sm text-success">{{ message }}</p>
      <p v-else role="alert" class="text-sm text-destructive">{{ message }}</p>

      <div v-if="needsVerification" class="space-y-3">
        <p class="text-sm text-muted-foreground">
          Confirme o e-mail da sua conta (enviamos um link de confirmação) e depois toque em "Já
          confirmei".
        </p>
        <div class="flex flex-wrap gap-3">
          <Button size="sm" :disabled="auth.isBusy" @click="confirmAndRetry"
            >Já confirmei o e-mail</Button
          >
          <Button variant="outline" size="sm" :disabled="auth.isBusy" @click="resendConfirmation">
            Reenviar confirmação
          </Button>
        </div>
        <p v-if="resent" role="status" class="text-sm text-success">
          Novo e-mail de confirmação enviado.
        </p>
      </div>

      <div class="flex flex-wrap gap-3">
        <RouterLink
          v-if="status === 'done' && workspaceId"
          to="/hoje"
          :class="buttonVariants({ size: 'sm' })"
        >
          Ir para Hoje
        </RouterLink>
        <RouterLink to="/espacos" :class="buttonVariants({ variant: 'outline', size: 'sm' })">
          Ver meus espaços
        </RouterLink>
      </div>
    </section>
  </div>
</template>
