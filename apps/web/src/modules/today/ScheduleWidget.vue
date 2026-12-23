<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { peopleOn } from '@/core/schedule/schedule.logic'
import { useScheduleStore } from '@/core/schedule/schedule.store'
import Skeleton from '@/shared/ui/Skeleton.vue'

/** Quem do espaço ativo está de folga hoje. Registrar e ver outros dias fica no módulo Folgas. */
const props = defineProps<{ today: string }>()
const auth = useAuthStore()
const schedule = useScheduleStore()
const off = computed(() =>
  peopleOn(schedule.entries, props.today).filter((person) => person.kind === 'folga'),
)
</script>

<template>
  <p v-if="schedule.error" role="alert" class="text-sm text-destructive">{{ schedule.error }}</p>
  <Skeleton v-else-if="!schedule.loaded" label="Carregando folgas…" block-class="h-5" />
  <p v-else-if="off.length === 0" class="text-sm text-muted-foreground">
    Nenhuma folga registrada para hoje neste espaço.
  </p>
  <ul v-else aria-label="De folga hoje" class="divide-y divide-border text-sm">
    <li v-for="person in off" :key="person.uid" class="break-words py-2">
      <span class="font-medium">{{ person.name }}</span>
      <template v-if="person.uid === auth.user?.uid"> (você)</template>
      <span v-if="person.note" class="block text-xs text-muted-foreground">{{ person.note }}</span>
    </li>
  </ul>
</template>
