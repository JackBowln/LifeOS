<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { describeWrite, differences } from '@/core/offline/describe'
import { isOnline } from '@/core/offline/network'
import { outbox, type PendingWrite } from '@/core/offline/outbox'
import { keepMine, storedOf } from '@/core/offline/sync'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useWorkStore } from '@/core/work/work.store'
import Button from '@/shared/ui/Button.vue'

/** Alteração que a conta não aceitou: a pessoa compara e decide (ADR-113). */
const props = defineProps<{ write: PendingWrite }>()

const work = useWorkStore()
const confirm = useConfirmStore()
const stored = ref<Record<string, unknown> | null>(null)
const state = ref<'loading' | 'ready' | 'failed'>('loading')

async function load(): Promise<void> {
  state.value = 'loading'
  try {
    stored.value = await storedOf(props.write)
    state.value = 'ready'
  } catch {
    state.value = 'failed'
  }
}
watch([() => props.write.revision, isOnline], () => void load(), { immediate: true })

const about = computed(() => describeWrite(props.write, stored.value))
const fields = computed(() =>
  stored.value
    ? differences(
        props.write,
        stored.value,
        (id) => work.projects.find((project) => project.id === id)?.title ?? 'outro projeto',
      )
    : [],
)

function sendMine(): void {
  const version = stored.value?.version
  keepMine(props.write, typeof version === 'number' ? version : null)
}

async function discard(): Promise<void> {
  // Guardada antes de perguntar: a alteração exibida pode mudar enquanto o diálogo está aberto.
  const write = props.write
  const accepted = await confirm.ask({
    title: 'Descartar a sua alteração?',
    text: `A sua alteração em "${about.value.name}" será perdida. Não dá para desfazer.`,
    action: 'Descartar alteração',
    destructive: true,
  })
  if (accepted) outbox.remove(write)
}
</script>

<template>
  <li class="space-y-2 border-t border-border pt-3">
    <p class="font-medium break-words">{{ about.kind }}: {{ about.name }}</p>
    <p>
      {{
        write.status === 'conflict'
          ? 'Mudou em outro lugar depois da sua edição. O que vale agora é o que está na conta.'
          : 'A conta recusou esta alteração. Você pode não ter mais permissão neste espaço.'
      }}
    </p>

    <p v-if="state === 'loading'" class="text-muted-foreground">Comparando com a conta…</p>
    <p v-else-if="state === 'failed'" class="text-muted-foreground">
      Não foi possível ler a versão da conta agora.
      <button type="button" class="underline underline-offset-2" @click="load">
        Tentar de novo
      </button>
    </p>
    <dl v-else class="space-y-2">
      <div
        v-for="field in fields"
        :key="field.label"
        class="grid gap-1 sm:grid-cols-[8rem_1fr_1fr]"
      >
        <dt class="font-medium">{{ field.label }}</dt>
        <dd class="max-h-40 overflow-y-auto break-words whitespace-pre-wrap" tabindex="0">
          <span class="text-muted-foreground">Sua: </span>{{ field.mine }}
        </dd>
        <dd class="max-h-40 overflow-y-auto break-words whitespace-pre-wrap" tabindex="0">
          <span class="text-muted-foreground">Na conta: </span>{{ field.theirs }}
        </dd>
      </div>
    </dl>

    <div class="flex flex-wrap gap-2">
      <Button size="sm" :disabled="state !== 'ready' || !isOnline" @click="sendMine">
        {{ write.status === 'conflict' ? 'Usar a minha' : 'Tentar de novo' }}
      </Button>
      <Button size="sm" variant="outline" @click="discard">
        {{ write.status === 'conflict' ? 'Ficar com a da conta' : 'Descartar' }}
      </Button>
    </div>
  </li>
</template>
