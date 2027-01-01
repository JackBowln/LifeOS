<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DrawerContent,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle,
  DrawerViewport,
  DrawerVirtualKeyboardProvider,
} from 'reka-ui'
import Button from './Button.vue'

/**
 * Folha para criar e editar (ADR-132): sobe de baixo no celular e abre como diálogo a partir de
 * 768 px. Nunca se fecha sozinha: pede com `dismiss`, e quem usa decide (ver core/ui/useSheet).
 */
const props = defineProps<{
  open: boolean
  title: string
  /** Sem ele, a folha não é um formulário: cada campo grava sozinho e o rodapé só tem Fechar. */
  submitLabel?: string
  /** Há algo digitado: arrastar para fechar volta ao lugar enquanto a pessoa decide. */
  dirty?: boolean
  busy?: boolean
  disabled?: boolean
  error?: string | null
  /** Sem internet, e este formulário não tem fila: avisa antes de a pessoa preencher. */
  offline?: boolean
  /** O envio apaga algo: o botão avisa pela cor. */
  destructive?: boolean
  /** Diálogo largo no computador, para formulário longo ou com leitor de arquivo. */
  wide?: boolean
}>()
/** `closed` recebe o evento de devolver o foco: quem usa pode cancelá-lo e escolher outro lugar. */
const emit = defineEmits<{ dismiss: []; submit: []; closed: [event: Event] }>()
defineSlots<{ default(): unknown }>()

// Escolhido ao abrir: girar o aparelho trocaria o componente e apagaria o foco e a rolagem.
const drawer = ref(false)
watch(
  () => props.open,
  (open) => {
    if (open) drawer.value = !window.matchMedia('(min-width: 768px)').matches
  },
  { immediate: true },
)

function onOpenChange(open: boolean, details?: { cancel(): void }): void {
  if (open) return
  if (props.dirty || props.busy) details?.cancel()
  if (!props.busy) emit('dismiss')
}

/**
 * O WebKit rola só até a linha do cursor e deixa o campo cortado em telas baixas. No quadro
 * seguinte, porque a biblioteca desloca o campo por um instante ao focar com o teclado virtual.
 */
function showWholeField({ target }: FocusEvent): void {
  requestAnimationFrame(() => (target as Element).scrollIntoView({ block: 'nearest' }))
}

/** Para consultar, o foco fica na folha: no primeiro campo, abriria o teclado do celular. */
function onOpenFocus(event: Event): void {
  if (props.submitLabel) return
  event.preventDefault()
  ;(event.target as HTMLElement).focus()
}

/**
 * Com mouse em janela estreita, a folha captura o ponteiro para arrastar e o clique não chega ao
 * <summary>, que a biblioteca não conta como controle.
 */
function keepSummaryClick(event: PointerEvent): void {
  if ((event.target as Element).closest('summary')) event.stopPropagation()
}

const FORM_CLASS = 'flex min-h-0 flex-1 flex-col'
const BODY_CLASS = 'min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-1'
const FOOTER_CLASS = 'flex flex-wrap justify-end gap-2 px-5 pt-3 pb-5'
</script>

<template>
  <component :is="drawer ? DrawerRoot : DialogRoot" :open="open" @update:open="onOpenChange">
    <component :is="drawer ? DrawerPortal : DialogPortal">
      <component
        :is="drawer ? DrawerOverlay : DialogOverlay"
        class="motion-overlay fixed inset-0 z-50 bg-black/40"
      />
      <component :is="drawer ? DrawerVirtualKeyboardProvider : 'div'">
        <component
          :is="drawer ? DrawerViewport : 'div'"
          :class="
            drawer
              ? 'pointer-events-none fixed inset-0 z-50 flex items-end pt-10 pb-[var(--drawer-keyboard-inset,0px)]'
              : ''
          "
        >
          <component
            :is="drawer ? DrawerContent : DialogContent"
            :aria-describedby="undefined"
            class="flex flex-col border-border bg-popover outline-none text-popover-foreground shadow-xl"
            :class="
              drawer
                ? 'folha motion-sheet pointer-events-auto max-h-full w-full rounded-t-2xl border-t pb-[env(safe-area-inset-bottom)]'
                : [
                    'motion-dialog fixed inset-x-0 top-[8dvh] z-50 mx-auto max-h-[84dvh] rounded-2xl border',
                    wide ? 'w-[min(92vw,56rem)]' : 'w-[min(92vw,34rem)]',
                  ]
            "
            @open-auto-focus="onOpenFocus"
            @close-auto-focus="emit('closed', $event)"
          >
            <div
              v-if="drawer"
              data-testid="folha-alca"
              class="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-border"
              aria-hidden="true"
            />
            <component
              :is="drawer ? DrawerTitle : DialogTitle"
              class="px-5 pt-4 pb-3 text-base font-semibold"
            >
              {{ title }}
            </component>
            <component
              :is="submitLabel ? 'form' : 'div'"
              :class="FORM_CLASS"
              novalidate
              @submit.prevent="emit('submit')"
            >
              <div :class="BODY_CLASS" @focusin="showWholeField" @pointerdown="keepSummaryClick">
                <p
                  v-if="offline"
                  role="status"
                  class="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground"
                >
                  Sem internet: dá para preencher, mas só salva quando a conexão voltar.
                </p>
                <slot />
              </div>
              <p v-if="error" role="alert" class="px-5 pt-3 text-sm text-destructive">
                {{ error }}
              </p>
              <div :class="FOOTER_CLASS">
                <Button variant="outline" :disabled="busy" @click="emit('dismiss')">
                  {{ submitLabel ? 'Cancelar' : 'Fechar' }}
                </Button>
                <Button
                  v-if="submitLabel"
                  type="submit"
                  :variant="destructive ? 'destructive' : 'default'"
                  :busy="busy"
                  :disabled="disabled"
                >
                  {{ submitLabel }}
                </Button>
              </div>
            </component>
          </component>
        </component>
      </component>
    </component>
  </component>
</template>

<style scoped>
/* A folha acompanha o dedo; ao soltar sem fechar, volta ao lugar. */
.folha {
  transform: translateY(var(--drawer-swipe-movement-y, 0px));
}
@media (prefers-reduced-motion: no-preference) {
  .folha {
    transition: transform 250ms cubic-bezier(0.32, 0.72, 0, 1);
  }
  .folha[data-swiping] {
    transition: none;
  }
}
</style>
