<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ASSISTANT_DAILY_QUESTIONS,
  ASSISTANT_MONTHLY_USD_MAX,
  type AssistantOverview,
  type AssistantSpace,
} from '@lifeos/contracts'
import { SpaceApiError } from '@/core/spaces/spaces.api'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useConfirmStore } from '@/core/ui/confirm.store'
import Button from '@/shared/ui/Button.vue'
import {
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  subsectionClass,
} from '@/shared/ui/section.variants'
import { assistantApi } from './assistant.api'

/** O que o assistente lê, para onde os dados vão e quem autoriza (ADR-150). */
const props = defineProps<{ overview: AssistantOverview }>()
const emit = defineEmits<{ changed: [] }>()

const confirm = useConfirmStore()
const spacesStore = useSpacesStore()
const semantic = ref(props.overview.semantic)
const busy = ref(false)
const error = ref<string | null>(null)
const shared = computed(() => props.overview.spaces.filter(({ type }) => type === 'shared'))

async function perform(work: () => Promise<unknown>): Promise<void> {
  busy.value = true
  error.value = null
  try {
    await work()
    emit('changed')
  } catch (cause) {
    error.value =
      cause instanceof SpaceApiError ? cause.message : 'Não foi possível concluir agora.'
    semantic.value = props.overview.semantic
  } finally {
    busy.value = false
  }
}

const save = (enabled: boolean) =>
  perform(() => assistantApi.saveSettings({ enabled, semantic: semantic.value }))

function onSemantic(): void {
  if (props.overview.enabled) void save(true)
}

async function authorize(space: AssistantSpace): Promise<void> {
  const accepted =
    space.allowed ||
    (await confirm.ask({
      title: `Deixar o assistente ler ${space.name}?`,
      text: 'Os membros que usam o assistente poderão perguntar sobre este espaço, e o que todos escreveram nele poderá ser enviado ao Google. Cada membro verá um aviso.',
      action: 'Autorizar espaço',
    }))
  if (!accepted) return
  await perform(async () => {
    const { assistantAt } = await assistantApi.authorizeSpace(space.id, !space.allowed)
    spacesStore.setAssistantAt(space.id, assistantAt)
  })
}
</script>

<template>
  <section aria-labelledby="assistente-dados" :class="sectionClass" class="space-y-4">
    <div class="space-y-2">
      <h2 id="assistente-dados" :class="sectionTitleClass">Dados e permissões</h2>
      <p class="text-sm text-muted-foreground">
        O assistente lê tarefas, projetos, caixa de entrada, notas e itens das coleções. O diário e
        o resto do app ficam de fora. A pergunta e os registros que servem para responder vão para o
        Google, processados na União Europeia. O Google não treina modelos com eles, mas pode
        guardar pedidos por um tempo para detectar abuso.
      </p>
      <p class="text-sm text-muted-foreground">
        Limites: {{ ASSISTANT_DAILY_QUESTIONS }} perguntas e buscas por pessoa por dia, e US$
        {{ ASSISTANT_MONTHLY_USD_MAX }} por mês para o app inteiro, no máximo.
      </p>
    </div>

    <label class="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
      <input
        v-model="semantic"
        type="checkbox"
        class="mt-0.5 size-4 shrink-0 accent-primary"
        :disabled="busy"
        aria-describedby="assistente-significado-ajuda"
        @change="onSemantic"
      />
      <span>
        <span class="font-medium">Busca por significado</span>
        <span id="assistente-significado-ajuda" class="block text-muted-foreground">
          Acha registros sobre o assunto mesmo sem as palavras exatas. Para isso, o texto de todos
          os registros dos espaços abaixo vai para o Google, não só o dos que respondem à pergunta.
        </span>
      </span>
    </label>

    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
    <Button v-if="!overview.enabled" :busy="busy" @click="save(true)">Ligar o assistente</Button>
    <Button v-else variant="outline" :busy="busy" @click="save(false)">
      Desligar o assistente
    </Button>

    <div :class="subsectionClass" class="space-y-2">
      <h3 class="text-sm font-semibold">Espaços</h3>
      <p class="text-sm text-muted-foreground">
        Seu espaço pessoal entra quando você liga o assistente. Um espaço compartilhado só entra se
        o dono dele autorizar.
      </p>
      <ul v-if="shared.length" :class="ruledListClass">
        <li
          v-for="space in shared"
          :key="space.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
        >
          <p class="min-w-0 wrap-anywhere">
            <span class="font-medium">{{ space.name }}</span>
            <span class="text-muted-foreground">
              · {{ space.allowed ? 'Autorizado pelo dono' : 'Não autorizado' }}
            </span>
          </p>
          <Button
            v-if="space.canAuthorize"
            variant="outline"
            size="sm"
            :busy="busy"
            :aria-label="`${space.allowed ? 'Revogar' : 'Autorizar'} ${space.name}`"
            @click="authorize(space)"
          >
            {{ space.allowed ? 'Revogar' : 'Autorizar' }}
          </Button>
        </li>
      </ul>
    </div>
  </section>
</template>
