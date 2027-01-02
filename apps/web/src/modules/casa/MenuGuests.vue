<script setup lang="ts">
import { ref } from 'vue'
import { EmailSchema, type CasaMenuGuestView, type ManageMenuGuestsInput } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { manageMenuGuestsCall } from '@/core/casa/casa.repo'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/** Quem recebe o cardápio sem ter conta (LIFE-83). Só o dono do espaço vê os endereços. */
const props = defineProps<{ workspaceId: string }>()

const auth = useAuthStore()

const STATE_LABEL: Record<CasaMenuGuestView['state'], string> = {
  invited: 'Aguardando a pessoa confirmar',
  confirmed: 'Recebe o cardápio',
  left: 'Não quer receber',
}

/** Nulo: ainda não se sabe. */
const guests = ref<CasaMenuGuestView[] | null>(null)
const email = ref('')
const busy = ref(false)
const message = ref('')
const problem = ref('')

async function run(change: Omit<ManageMenuGuestsInput, 'workspaceId'>, done = ''): Promise<void> {
  if (busy.value) return
  busy.value = true
  message.value = ''
  problem.value = ''
  try {
    // O servidor exige o e-mail do dono confirmado, e a confirmação pode ser recente.
    if (change.add) await auth.refreshVerification()
    guests.value = (
      await manageMenuGuestsCall({ workspaceId: props.workspaceId, ...change })
    ).guests
    message.value = done
    if (change.add) email.value = ''
  } catch (cause) {
    problem.value = cause instanceof Error ? cause.message : 'Não foi possível concluir agora.'
  } finally {
    busy.value = false
  }
}

function invite(): void {
  const parsed = EmailSchema.safeParse(email.value)
  message.value = ''
  problem.value = parsed.success ? '' : 'Confira o formato do e-mail.'
  if (parsed.success)
    void run({ add: parsed.data }, 'Pedido enviado. O cardápio só vai depois que a pessoa aceitar.')
}

void run({})
</script>

<template>
  <section aria-labelledby="casa-cardapio-pessoas" :class="sectionClass" class="space-y-3">
    <h2 id="casa-cardapio-pessoas" :class="sectionTitleClass">Receber sem ter conta</h2>
    <p class="text-sm text-muted-foreground">
      Convide alguém a receber o cardápio por e-mail. A pessoa recebe um pedido com o seu e-mail,
      decide se aceita e pode sair quando quiser.
    </p>
    <form class="flex flex-wrap items-end gap-3" @submit.prevent="invite">
      <div class="min-w-0 basis-64 space-y-1">
        <label for="casa-cardapio-email" class="text-sm font-medium">E-mail da pessoa</label>
        <input
          id="casa-cardapio-email"
          v-model="email"
          type="email"
          autocomplete="off"
          maxlength="254"
          :class="fieldClass"
        />
      </div>
      <Button type="submit" variant="outline" :busy="busy" :disabled="!email.trim()">
        Enviar pedido
      </Button>
    </form>
    <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
    <p v-if="message" role="status" class="text-sm">{{ message }}</p>
    <ul v-if="guests?.length" :class="ruledListClass" class="text-sm">
      <li
        v-for="guest in guests"
        :key="guest.email"
        class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
      >
        <span class="min-w-0">
          <span class="wrap-anywhere">{{ guest.email }}</span>
          <span class="block text-muted-foreground">{{ STATE_LABEL[guest.state] }}</span>
        </span>
        <Button
          v-if="guest.state !== 'left'"
          variant="ghost"
          size="sm"
          :disabled="busy"
          :aria-label="`Remover ${guest.email}`"
          @click="run({ remove: guest.email }, `${guest.email} não recebe mais o cardápio.`)"
        >
          Remover
        </Button>
      </li>
    </ul>
    <p v-else-if="guests" :class="emptyClass">Ninguém convidado ainda.</p>
    <Button v-else-if="problem" variant="outline" size="sm" @click="run({})">
      Tentar de novo
    </Button>
  </section>
</template>
