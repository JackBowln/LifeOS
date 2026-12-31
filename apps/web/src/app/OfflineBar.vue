<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { deviceCopyOwner } from '@/core/offline/device-copy'
import { isOnline } from '@/core/offline/network'
import { outbox } from '@/core/offline/outbox'
import { useOutboxSync } from '@/core/offline/useOutboxSync'
import OfflineConflict from './OfflineConflict.vue'

/** Estado da conexão e da fila de envio, em todas as telas (ADR-113). */
useOutboxSync()

const auth = useAuthStore()
const pending = computed(() => outbox.entries.value.filter((write) => write.status === 'pending'))
// A lista de compras passa sempre pela fila: com internet, a faixa só aparece se o envio demorar.
const quiet = computed(() => isOnline.value && pending.value.every((write) => write.lastWins))
const slow = ref(false)
watch(
  () => quiet.value && pending.value.length > 0,
  (sending, _before, onCleanup) => {
    slow.value = false
    if (!sending) return
    const timer = setTimeout(() => (slow.value = true), 3_000)
    onCleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)
const waiting = computed(() => (quiet.value && !slow.value ? 0 : pending.value.length))
const problems = computed(() => outbox.entries.value.filter((write) => write.status !== 'pending'))
const open = ref(false)
const hasCopy = deviceCopyOwner() !== null

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`
</script>

<template>
  <!-- Só existe quando há o que dizer: uma região vazia competiria com as mensagens de cada tela. -->
  <aside
    v-if="auth.user && (!isOnline || waiting || problems.length)"
    aria-label="Conexão e envio"
    class="border-b border-border bg-muted text-sm"
  >
    <div class="mx-auto w-full max-w-5xl space-y-2 px-4 py-3 md:px-8">
      <div v-if="!isOnline" role="status" class="space-y-1">
        <p>
          <strong class="font-semibold">Sem conexão.</strong>
          Tarefas, projetos, caixa de entrada, notas e listas de compras podem ser editados: ficam
          neste aparelho e vão para a conta quando a internet voltar. O resto exige internet para
          salvar.
        </p>
        <p v-if="!hasCopy" class="text-muted-foreground">
          Não feche o app se quiser continuar lendo: a cópia para abrir sem conexão está desligada
          nas configurações.
        </p>
      </div>
      <p v-if="waiting" role="status">
        {{
          isOnline
            ? `Enviando ${count(waiting, 'alteração', 'alterações')}…`
            : `${count(waiting, 'alteração espera', 'alterações esperam')} o envio.`
        }}
      </p>
      <template v-if="problems.length">
        <p role="alert">
          {{
            count(
              problems.length,
              'alteração sua não foi enviada e precisa de decisão.',
              'alterações suas não foram enviadas e precisam de decisão.',
            )
          }}
          <button
            type="button"
            class="font-medium underline underline-offset-2"
            :aria-expanded="open"
            aria-controls="alteracoes-nao-enviadas"
            @click="open = !open"
          >
            {{ open ? 'Ocultar' : 'Ver e decidir' }}
          </button>
        </p>
        <ul v-if="open" id="alteracoes-nao-enviadas" class="space-y-3">
          <OfflineConflict
            v-for="write in problems"
            :key="`${write.path}/${write.id}`"
            :write="write"
          />
        </ul>
      </template>
    </div>
  </aside>
</template>
