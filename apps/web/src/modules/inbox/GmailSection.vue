<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import GmailList from '@/core/gmail/GmailList.vue'
import { useGmailStore } from '@/core/gmail/gmail.store'
import { readIntegrationStatus } from '@/core/integrations/integrations.api'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Últimos e-mails recebidos (ADR-147). Só aparece com o Gmail conectado; nada entra no espaço. */
const SHOWN = 5
const gmail = useGmailStore()
const connected = ref(false)

onMounted(async () => {
  // Sem conta conectada, não chama a função. Falha ao ler o estado só deixa o bloco de fora.
  connected.value = (await readIntegrationStatus('gmail').catch(() => null)) !== null
  if (connected.value) await gmail.open('')
})
</script>

<template>
  <section
    v-if="connected"
    aria-labelledby="entrada-emails"
    :class="sectionClass"
    class="space-y-3"
  >
    <h2 id="entrada-emails" :class="sectionTitleClass">E-mails recebidos</h2>
    <p class="text-xs text-muted-foreground">
      Vêm do seu Gmail e só você vê, mesmo em um espaço compartilhado.
    </p>
    <p v-if="gmail.error" role="alert" class="text-sm text-destructive">{{ gmail.error }}</p>
    <GmailList v-if="gmail.messages.length" :messages="gmail.messages.slice(0, SHOWN)" />
    <Skeleton v-else-if="!gmail.readAt && !gmail.error" label="Carregando os e-mails…" />
    <p v-else-if="!gmail.error" :class="emptyClass">Nenhum e-mail recebido.</p>
    <RouterLink to="/emails" :class="buttonVariants({ variant: 'ghost', size: 'sm' })"
      >Ver todos os e-mails</RouterLink
    >
  </section>
</template>
