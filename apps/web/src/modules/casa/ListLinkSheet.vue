<script setup lang="ts">
import { ref, watch } from 'vue'
import { Link2 } from 'lucide-vue-next'
import type { CasaListInput } from '@lifeos/contracts'
import { createListLinkCall, listLinkCall, revokeListLinkCall } from '@/core/casa/casa.repo'
import { linkUntil } from '@/core/casa/casa.shopping'
import { sendText } from '@/core/ui/sendText'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Link para marcar uma lista sem conta (LIFE-122): gerar, enviar e desligar. */
const props = defineProps<{ open: boolean; list: CasaListInput & { name: string } }>()
const emit = defineEmits<{ dismiss: [] }>()

/** Indefinido: ainda não se sabe. Nulo: nenhum link funciona. */
const expiresAt = ref<string | null | undefined>()
/** Só existe logo depois de gerar: o servidor guarda apenas o hash. */
const url = ref('')
const busy = ref(false)
const problem = ref<string | null>(null)

async function run(work: () => Promise<{ expiresAt: string | null; token?: string }>) {
  busy.value = true
  problem.value = null
  try {
    const result = await work()
    expiresAt.value = result.expiresAt
    url.value = result.token ? `${window.location.origin}/lista#${result.token}` : ''
  } catch (cause) {
    problem.value = cause instanceof Error ? cause.message : 'Não foi possível concluir agora.'
  } finally {
    busy.value = false
  }
}

const target = (): CasaListInput => ({
  workspaceId: props.list.workspaceId,
  listId: props.list.listId,
})
const load = () => run(() => listLinkCall(target()))
const generate = () => run(() => createListLinkCall(target()))
const revoke = () => run(() => revokeListLinkCall(target()))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    expiresAt.value = undefined
    url.value = ''
    void load()
  },
)

const send = () =>
  sendText(`Lista de compras: ${props.list.name}\n${url.value}`, {
    copied: 'Link copiado. Cole onde quiser enviar.',
    failed: 'Não foi possível copiar. Selecione o link e copie.',
  })
</script>

<template>
  <FormSheet
    :open="open"
    :title="`Link de ${list.name}`"
    :busy="busy"
    :error="problem"
    @dismiss="emit('dismiss')"
  >
    <div class="space-y-3 text-sm">
      <p>
        Quem tiver o link, mesmo encaminhado, vê os itens desta lista e marca o que comprou, sem
        conta. Não dá para adicionar, mudar ou remover itens, nem ver outras listas, preços ou
        pessoas.
      </p>
      <p class="text-muted-foreground">
        Vale até a compra ser concluída, por no máximo 7 dias. Você pode desligar antes.
      </p>

      <div v-if="url" class="space-y-2">
        <label for="casa-link" class="font-medium">Link da lista</label>
        <input
          id="casa-link"
          :value="url"
          readonly
          :class="fieldClass"
          @focus="($event.target as HTMLInputElement).select()"
        />
        <p class="text-muted-foreground">
          Envie agora: depois de fechar, ele não aparece de novo aqui.
        </p>
      </div>
      <p v-if="expiresAt" role="status">
        Link ativo {{ linkUntil(expiresAt) }}.
        <template v-if="!url">Para enviar de novo, gere outro: o anterior para de valer.</template>
      </p>
      <p v-else-if="expiresAt === null" role="status">Nenhum link ativo.</p>
      <p v-else-if="busy" role="status" class="text-muted-foreground">
        Conferindo se já há um link…
      </p>

      <div class="flex flex-wrap gap-2">
        <Button v-if="url" @click="send">
          <Link2 class="size-4" aria-hidden="true" />Enviar link
        </Button>
        <Button v-else-if="expiresAt !== undefined" :busy="busy" @click="generate">
          {{ expiresAt ? 'Gerar novo link' : 'Gerar link' }}
        </Button>
        <Button v-else-if="problem" variant="outline" @click="load">Tentar de novo</Button>
        <Button v-if="expiresAt" variant="outline" :disabled="busy" @click="revoke">
          Desligar link
        </Button>
      </div>
    </div>
  </FormSheet>
</template>
