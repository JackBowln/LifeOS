<script setup lang="ts">
import { ref } from 'vue'
import { GMAIL_SUBJECT_MAX, GmailDraftInputSchema } from '@lifeos/contracts'
import { createGmailDraft } from '@/core/integrations/integrations.api'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

/** Cria um rascunho no Gmail (ADR-147). Não há como enviar daqui. */
const emit = defineEmits<{ created: [] }>()

const to = ref('')
const subject = ref('')
const body = ref('')
const saving = ref(false)
const error = ref<string | null>(null)
const {
  open: isOpen,
  dirty,
  dismiss,
  show,
  offline,
} = useDraftSheet(() => [to.value, subject.value, body.value])

function open(): void {
  to.value = ''
  subject.value = ''
  body.value = ''
  error.value = null
  show()
}

async function submit(): Promise<void> {
  const draft = GmailDraftInputSchema.safeParse({
    to: to.value.split(/[\s,;]+/).filter(Boolean),
    subject: subject.value,
    body: body.value,
  })
  if (!draft.success) {
    error.value = draft.error.issues[0]?.message ?? 'Confira os campos.'
    return
  }
  saving.value = true
  error.value = null
  try {
    await createGmailDraft(draft.data)
    isOpen.value = false
    emit('created')
  } catch (cause) {
    error.value = (cause as Error).message
  } finally {
    saving.value = false
  }
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    title="Novo rascunho"
    submit-label="Criar rascunho"
    :dirty="dirty"
    :busy="saving"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <p class="text-sm text-muted-foreground">
      O rascunho vai para o seu Gmail. O LifeOS não envia: revise e envie por lá.
    </p>
    <div class="space-y-1">
      <label for="rascunho-para" class="text-sm font-medium">Para (opcional)</label>
      <input
        id="rascunho-para"
        v-model="to"
        type="text"
        inputmode="email"
        autocapitalize="none"
        autocomplete="off"
        aria-describedby="rascunho-para-ajuda"
        :class="fieldClass"
      />
      <p id="rascunho-para-ajuda" class="text-xs text-muted-foreground">
        Só os endereços. Separe vários com vírgula.
      </p>
    </div>
    <div class="space-y-1">
      <label for="rascunho-assunto" class="text-sm font-medium">Assunto</label>
      <input
        id="rascunho-assunto"
        v-model="subject"
        type="text"
        :maxlength="GMAIL_SUBJECT_MAX"
        :class="fieldClass"
      />
    </div>
    <div class="space-y-1">
      <label for="rascunho-mensagem" class="text-sm font-medium">Mensagem</label>
      <textarea id="rascunho-mensagem" v-model="body" rows="8" :class="areaClass" />
    </div>
  </FormSheet>
</template>
