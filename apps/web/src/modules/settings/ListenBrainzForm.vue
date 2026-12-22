<script setup lang="ts">
import { ref } from 'vue'
import { IntegrationApiError, connectListenBrainz } from '@/core/integrations/integrations.api'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** ListenBrainz (ADR-050): só o nome de usuário público; nenhum token. */
const emit = defineEmits<{ connected: [] }>()
const user = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

async function submit(): Promise<void> {
  error.value = null
  const username = user.value.trim()
  if (username === '') {
    error.value = 'Informe o usuário do ListenBrainz.'
    return
  }
  busy.value = true
  try {
    await connectListenBrainz({ username })
    emit('connected')
  } catch (caught) {
    error.value =
      caught instanceof IntegrationApiError ? caught.message : 'Não foi possível conectar agora.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="submit">
    <div class="space-y-1">
      <label for="listenbrainz-usuario" class="text-sm font-medium">Usuário no ListenBrainz</label>
      <input
        id="listenbrainz-usuario"
        v-model="user"
        type="text"
        maxlength="64"
        autocomplete="off"
        :class="fieldClass"
        class="w-56"
      />
    </div>
    <Button type="submit" size="sm" :busy="busy">
      {{ busy ? 'Conectando…' : 'Conectar ListenBrainz' }}
    </Button>
    <p v-if="error" role="alert" class="w-full text-sm text-destructive">{{ error }}</p>
  </form>
</template>
