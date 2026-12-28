<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { GmailMessage } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { htmlToText } from '@/core/gmail/html-text'
import { gmailMessage } from '@/core/integrations/integrations.api'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Uma mensagem, só em texto (ADR-147): formatação, links e imagens ficam no Gmail. */
const props = defineProps<{ id: string }>()

const preferences = usePreferencesStore()
const title = useTemplateRef('title')
const message = ref<GmailMessage | null>(null)
const phase = ref<'loading' | 'ready' | 'missing' | 'failed'>('loading')
const error = ref('')

const text = computed(() =>
  (message.value?.content ?? [])
    .map(({ kind, value }) => (kind === 'html' ? htmlToText(value) : value.trim()))
    .filter(Boolean)
    .join('\n\n'),
)
const when = (iso: string) => formatDateTime(iso, preferences.prefs.timeZone || env.defaultTimeZone)

let request = 0
async function load(): Promise<void> {
  const asked = ++request
  phase.value = 'loading'
  try {
    const found = await gmailMessage(props.id)
    if (asked !== request) return
    message.value = found
    phase.value = found ? 'ready' : 'missing'
    await nextTick()
    title.value?.focus()
  } catch (cause) {
    if (asked !== request) return
    error.value = (cause as Error).message
    phase.value = 'failed'
  }
}
watch(() => props.id, load, { immediate: true })
</script>

<template>
  <div class="space-y-4">
    <RouterLink to="/emails" :class="buttonVariants({ variant: 'outline', size: 'sm' })"
      >Voltar para a lista</RouterLink
    >
    <Skeleton v-if="phase === 'loading'" label="Carregando a mensagem…" />
    <div v-else-if="phase === 'failed'" class="flex flex-wrap items-center gap-2">
      <p role="alert" class="text-sm text-destructive">{{ error }}</p>
      <Button variant="outline" size="sm" @click="load">Tentar de novo</Button>
    </div>
    <p v-else-if="phase === 'missing'" role="status" class="text-sm">
      Esta mensagem não está mais no Gmail.
    </p>
    <article
      v-else-if="message"
      aria-labelledby="email-assunto"
      :class="sectionClass"
      class="space-y-4 wrap-anywhere"
    >
      <h2
        id="email-assunto"
        ref="title"
        tabindex="-1"
        :class="sectionTitleClass"
        class="outline-none"
      >
        {{ message.subject || '(sem assunto)' }}
      </h2>
      <dl class="grid gap-1 text-sm">
        <div>
          <dt class="inline text-muted-foreground">De:</dt>
          <dd class="inline">&nbsp;{{ message.from || 'não informado' }}</dd>
        </div>
        <div v-if="message.to">
          <dt class="inline text-muted-foreground">Para:</dt>
          <dd class="inline">&nbsp;{{ message.to }}</dd>
        </div>
        <div>
          <dt class="inline text-muted-foreground">Data:</dt>
          <dd class="inline">&nbsp;{{ when(message.date) }}</dd>
        </div>
        <div v-if="message.attachments.length">
          <dt class="inline text-muted-foreground">Anexos (só no Gmail):</dt>
          <dd class="inline">&nbsp;{{ message.attachments.join(', ') }}</dd>
        </div>
      </dl>
      <p v-if="text" data-testid="email-texto" class="text-sm leading-relaxed whitespace-pre-wrap">
        {{ text }}
      </p>
      <p v-else class="text-sm text-muted-foreground">Esta mensagem não tem texto para mostrar.</p>
      <p v-if="message.truncated" class="text-sm">A mensagem é longa: aqui aparece só o começo.</p>
      <p class="text-xs text-muted-foreground">
        Aqui aparece só o texto. Para ver links, imagens e anexos,
        <a
          :href="`https://mail.google.com/mail/#all/${message.id}`"
          target="_blank"
          rel="noopener noreferrer"
          class="underline underline-offset-4"
          >abra no Gmail<span class="sr-only"> (em nova aba)</span></a
        >.
      </p>
    </article>
  </div>
</template>
