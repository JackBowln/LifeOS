<script setup lang="ts">
import type { GitHubItem } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { formatDateTime } from '@/shared/lib/format'
import { ruledListClass } from '@/shared/ui/section.variants'

/** Linhas de issues ou PRs. Cada uma abre no GitHub: aqui nada é alterado. */
defineProps<{ label: string; items: GitHubItem[] }>()
const preferences = usePreferencesStore()
const when = (iso: string) => formatDateTime(iso, preferences.prefs.timeZone || env.defaultTimeZone)
</script>

<template>
  <ul :aria-label="label" :class="ruledListClass">
    <li v-for="item in items" :key="item.url" class="py-3 text-sm wrap-anywhere">
      <a
        :href="item.url"
        target="_blank"
        rel="noopener noreferrer"
        class="font-medium underline underline-offset-4"
        >{{ item.title }}<span class="sr-only"> (abre no GitHub, em nova aba)</span></a
      >
      <p class="mt-1 text-xs text-muted-foreground">
        {{ item.kind === 'pull' ? 'PR' : 'Issue' }} {{ item.repository }}#{{ item.number
        }}<template v-if="item.draft">, rascunho</template
        ><template v-if="item.author">, por {{ item.author }}</template
        >. Mudou em {{ when(item.updatedAt) }}.
      </p>
    </li>
  </ul>
</template>
