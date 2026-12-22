<script setup lang="ts">
import { computed } from 'vue'
import type { CasaPurchase, UserPreferences } from '@lifeos/contracts'
import { explainPurchase, explainTotal } from '@/core/casa/casa.explain'
import { formatMoney } from '@/shared/lib/format'

/** Quanto cada pessoa paga e a conta que levou a esse valor. */
const props = defineProps<{
  purchase: Pick<CasaPurchase, 'items' | 'extras' | 'participantIds' | 'split' | 'currency'>
  nameOf: (personId: string) => string
  locale: UserPreferences['locale']
}>()

const money = (cents: number) => formatMoney(cents, props.purchase.currency, props.locale)
const total = computed(() => explainTotal(props.purchase, money))
const shares = computed(() => explainPurchase(props.purchase, money, props.locale))
</script>

<template>
  <ul class="space-y-2 text-sm">
    <li v-if="total" class="text-xs text-muted-foreground">{{ total }}</li>
    <li v-for="share in shares" :key="share.personId">
      <p class="flex justify-between gap-3 font-medium">
        <span>{{ nameOf(share.personId) }}</span>
        <span>{{ money(share.cents) }}</span>
      </p>
      <p v-for="(step, index) in share.steps" :key="index" class="text-xs text-muted-foreground">
        {{ step }}
      </p>
    </li>
  </ul>
</template>
