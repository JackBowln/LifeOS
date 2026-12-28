<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { GmailListItem } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { formatDateTime } from '@/shared/lib/format'
import { ruledListClass } from '@/shared/ui/section.variants'
import { htmlToText } from './html-text'

/** Linhas de e-mails. Cada uma abre a mensagem na página E-mails. */
defineProps<{ messages: GmailListItem[] }>()
const preferences = usePreferencesStore()
const when = (iso: string) => formatDateTime(iso, preferences.prefs.timeZone || env.defaultTimeZone)
</script>

<template>
  <ul aria-label="E-mails" :class="ruledListClass">
    <li v-for="message in messages" :key="message.id" class="py-3 text-sm wrap-anywhere">
      <RouterLink
        :to="{ path: '/emails', query: { mensagem: message.id } }"
        class="underline underline-offset-4"
        :class="message.unread ? 'font-semibold' : 'font-normal'"
        >{{ message.subject || '(sem assunto)'
        }}<span v-if="message.unread" class="sr-only"> (não lida)</span></RouterLink
      >
      <p class="mt-1 text-xs text-muted-foreground">
        {{ message.from || 'Remetente não informado' }}, {{ when(message.date) }}
      </p>
      <p v-if="message.snippet" class="mt-1 line-clamp-2 text-xs text-muted-foreground">
        {{ htmlToText(message.snippet) }}
      </p>
    </li>
  </ul>
</template>
