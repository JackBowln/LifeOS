<script setup lang="ts">
import { ref } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { getFirebase } from '@/core/firebase/firebase'
import { deviceCopyOwner, enableDeviceCopy, wipeDeviceCopy } from '@/core/offline/device-copy'
import { isOnline } from '@/core/offline/network'
import Button from '@/shared/ui/Button.vue'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Uso sem conexão (ADR-113). Ligar ou desligar recarrega a página: o Firestore só lê isto ao abrir. */
const auth = useAuthStore()
const enabled = deviceCopyOwner() !== null
const busy = ref(false)
const error = ref('')

async function toggle(): Promise<void> {
  const uid = auth.user?.uid
  if (!uid || busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (enabled) await wipeDeviceCopy(getFirebase().db).catch(() => undefined)
    else enableDeviceCopy(uid)
    window.location.reload()
  } catch {
    error.value = 'Este navegador não permite guardar dados no aparelho.'
    busy.value = false
  }
}
</script>

<template>
  <section v-if="auth.user" aria-labelledby="sem-conexao" :class="sectionClass" class="space-y-4">
    <h2 id="sem-conexao" :class="sectionTitleClass">Uso sem conexão</h2>
    <p class="text-sm">
      Sem internet, você pode editar tarefas, projetos, caixa de entrada e notas. As alterações
      ficam neste aparelho e vão para a conta quando a conexão voltar. Finanças, Casa, coleções,
      hábitos, arquivos e as demais telas exigem internet para salvar.
    </p>
    <p class="text-sm">
      Para também abrir o app sem internet, guarde uma cópia do que você já viu. Ela inclui dados
      pessoais, como finanças e documentos: ligue só em aparelho seu. Sair da conta apaga a cópia.
    </p>
    <p class="text-sm font-medium">Cópia neste aparelho: {{ enabled ? 'ligada' : 'desligada' }}</p>
    <Button variant="outline" :busy="busy" :disabled="!isOnline" @click="toggle">
      {{ enabled ? 'Desligar e apagar a cópia' : 'Guardar cópia neste aparelho' }}
    </Button>
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
  </section>
</template>
