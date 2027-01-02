<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import type { CasaMenuGuest } from '@lifeos/contracts'
import { CasaApiError, chooseMenuEmailCall } from '@/core/casa/casa.repo'
import Button from '@/shared/ui/Button.vue'

/**
 * Aceitar ou deixar de receber o cardápio, sem conta (LIFE-83). Abrir o link não muda nada:
 * antivírus e leitores de e-mail abrem links sozinhos.
 */
// O token vem depois do #: essa parte do endereço não sai do navegador sozinha.
const token = useRoute().hash.slice(1)

const state = ref<CasaMenuGuest['state'] | null>(null)
const invalid = ref(!token)
const busy = ref(false)
const changed = ref(false)
const problem = ref('')

async function run(choice: { receive?: boolean } = {}): Promise<void> {
  if (busy.value || invalid.value) return
  busy.value = true
  problem.value = ''
  try {
    state.value = (await chooseMenuEmailCall({ token, ...choice })).state
    changed.value = 'receive' in choice
  } catch (cause) {
    if (
      cause instanceof CasaApiError &&
      ['casa.link_invalid', 'validation.failed'].includes(cause.code ?? '')
    )
      invalid.value = true
    else problem.value = cause instanceof Error ? cause.message : 'Tente de novo.'
  } finally {
    busy.value = false
  }
}
void run()

const TEXT: Record<CasaMenuGuest['state'], string> = {
  invited: 'Alguém quer enviar a você o cardápio da semana por e-mail. Você aceita?',
  confirmed: 'Você recebe o cardápio da semana neste e-mail.',
  left: 'Você não recebe o cardápio, e ninguém deste espaço pode convidar você de novo. Se mudar de ideia, é só aceitar aqui.',
}
</script>

<template>
  <main id="conteudo" tabindex="-1" class="mx-auto min-h-dvh w-full max-w-xl space-y-4 px-4 py-8">
    <h1 class="text-2xl font-semibold tracking-tight">Cardápio por e-mail</h1>
    <template v-if="invalid">
      <p role="alert">Este link não vale mais.</p>
      <p class="text-sm text-muted-foreground">
        Este endereço não recebe o cardápio por este link. Para receber, peça um convite novo.
      </p>
    </template>
    <template v-else>
      <p v-if="state" role="status">
        <template v-if="changed">Pronto. </template>{{ TEXT[state] }}
      </p>
      <p v-else-if="!problem" role="status" class="text-sm text-muted-foreground">Carregando…</p>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <div class="flex flex-wrap gap-2">
        <Button v-if="state && state !== 'confirmed'" :busy="busy" @click="run({ receive: true })">
          Quero receber
        </Button>
        <Button
          v-if="state && state !== 'left'"
          variant="outline"
          :disabled="busy"
          @click="run({ receive: false })"
        >
          {{ state === 'invited' ? 'Não quero' : 'Sair da lista' }}
        </Button>
        <Button v-if="!state && problem" :busy="busy" @click="run()">Tentar de novo</Button>
      </div>
    </template>
  </main>
</template>
