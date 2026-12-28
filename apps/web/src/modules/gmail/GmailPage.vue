<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { GMAIL_QUERY_MAX, GmailMessageIdSchema } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import GmailList from '@/core/gmail/GmailList.vue'
import { useGmailStore } from '@/core/gmail/gmail.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import DraftSheet from './DraftSheet.vue'
import MessageView from './MessageView.vue'

/** E-mails do Gmail (ADR-147): leitura na hora e rascunhos. Nunca envia nem altera mensagens. */
const gmail = useGmailStore()
const preferences = usePreferencesStore()
const route = useRoute()
const sheet = useTemplateRef('sheet')
const search = ref(gmail.query)
const created = ref(false)

/** A mensagem aberta fica no endereço: voltar no navegador retorna à lista. */
const openId = computed(() => {
  const parsed = GmailMessageIdSchema.safeParse(route.query['mensagem'])
  return parsed.success ? parsed.data : null
})
const readAt = computed(
  () =>
    gmail.readAt && formatDateTime(gmail.readAt, preferences.prefs.timeZone || env.defaultTimeZone),
)

function newDraft(): void {
  created.value = false
  sheet.value?.open()
}

function clearSearch(): void {
  search.value = ''
  void gmail.load('')
}

onMounted(() => gmail.open())
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="E-mails"
      description="Mensagens do seu Gmail. Só você vê, nada fica guardado no LifeOS, e ler aqui não marca como lida."
    >
      <template v-if="gmail.connected" #actions>
        <Button variant="outline" size="sm" :busy="gmail.loading" @click="gmail.load()">
          Atualizar
        </Button>
        <Button v-if="gmail.canDraft" size="sm" @click="newDraft">Novo rascunho</Button>
      </template>
    </PageHeader>

    <p v-if="created" role="status" class="text-sm">
      Rascunho criado. Ele ainda não foi enviado:
      <a
        href="https://mail.google.com/mail/#drafts"
        target="_blank"
        rel="noopener noreferrer"
        class="underline underline-offset-4"
        >revise e envie no Gmail<span class="sr-only"> (em nova aba)</span></a
      >.
    </p>

    <MessageView v-if="openId" :id="openId" />

    <template v-else>
      <div v-if="gmail.error" class="flex flex-wrap items-center gap-2">
        <p role="alert" class="text-sm text-destructive">{{ gmail.error }}</p>
        <Button variant="outline" size="sm" @click="gmail.load()">Tentar de novo</Button>
        <RouterLink to="/configuracoes?grupo=conexoes" class="text-sm underline underline-offset-4"
          >Ver conexão</RouterLink
        >
      </div>

      <Skeleton v-if="gmail.connected === null && !gmail.error" label="Carregando os e-mails…" />

      <section v-else-if="gmail.connected === false" :class="[sectionClass, emptyClass]">
        <p>Nenhuma conta do Gmail conectada.</p>
        <RouterLink
          to="/configuracoes?grupo=conexoes"
          :class="buttonVariants({ variant: 'outline', size: 'sm' })"
          >Conectar em Configurações</RouterLink
        >
      </section>

      <template v-else-if="gmail.connected">
        <p v-if="!gmail.canDraft" class="text-sm">
          A permissão para criar rascunhos não foi marcada no Google. Para usá-la,
          <RouterLink to="/configuracoes?grupo=conexoes" class="underline underline-offset-4"
            >conecte o Gmail de novo</RouterLink
          >.
        </p>
        <form
          role="search"
          class="flex flex-wrap items-end gap-2"
          @submit.prevent="gmail.load(search.trim())"
        >
          <div class="min-w-0 flex-1 space-y-1">
            <label for="email-busca" class="text-sm font-medium">Procurar no Gmail</label>
            <input
              id="email-busca"
              v-model="search"
              type="search"
              :maxlength="GMAIL_QUERY_MAX"
              :class="fieldClass"
            />
          </div>
          <Button type="submit" variant="outline">Procurar</Button>
        </form>

        <section aria-labelledby="emails-lista" :class="sectionClass" class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="emails-lista" :class="sectionTitleClass">
              {{ gmail.query ? 'Resultados da busca' : 'Recebidos' }}
            </h2>
            <Button v-if="gmail.query" variant="outline" size="sm" @click="clearSearch">
              Limpar busca
            </Button>
          </div>
          <Skeleton
            v-if="gmail.loading && gmail.messages.length === 0"
            label="Carregando os e-mails…"
          />
          <template v-else>
            <p v-if="readAt" role="status" class="text-xs text-muted-foreground">
              Lido em {{ readAt }}.
            </p>
            <GmailList v-if="gmail.messages.length" :messages="gmail.messages" />
            <p v-else-if="!gmail.error" :class="emptyClass">
              {{ gmail.query ? 'Nenhum e-mail encontrado.' : 'Nenhum e-mail recebido.' }}
            </p>
          </template>
          <Button
            v-if="gmail.nextPageToken"
            variant="outline"
            size="sm"
            :busy="gmail.loading"
            @click="gmail.more"
          >
            Mostrar mais
          </Button>
        </section>
      </template>
    </template>

    <DraftSheet ref="sheet" @created="created = true" />
  </div>
</template>
