<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowLeft,
  ArrowRight,
  EyeOff,
  FoldHorizontal,
  GripVertical,
  UnfoldHorizontal,
} from 'lucide-vue-next'
import { TODAY_WIDGET_LABEL, type TodayWidgetId } from '@/core/today/today-layout'
import Button from '@/shared/ui/Button.vue'
import ModuleIcon from '@/shared/ui/ModuleIcon.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { sectionClass } from '@/shared/ui/section.variants'
import { TODAY_CARDS } from './cards'

/**
 * Moldura de um cartão do Hoje: título, atalho e, na organização, a alça e os botões. Nesse modo o
 * conteúdo fica inerte, para um toque não concluir nem abrir nada.
 */
const props = defineProps<{
  id: TodayWidgetId
  wide: boolean
  editing: boolean
  first: boolean
  last: boolean
  dragging: boolean
}>()
const emit = defineEmits<{
  move: [delta: -1 | 1]
  resize: []
  hide: []
  grab: [event: PointerEvent]
}>()
defineSlots<{ default(): unknown }>()

const info = computed(() => TODAY_CARDS[props.id])
const label = computed(() => TODAY_WIDGET_LABEL[props.id])
/** A faixa já é feita de cartões: fora da organização, ela fica direto sobre o fundo (ADR-130). */
const bare = computed(() => props.id === 'urgentes' && !props.editing)
</script>

<template>
  <!-- Sem transição: com "reduzir movimento", main.css dá 0,01 ms a tudo, e a posição lida no arraste
       viria do quadro anterior. -->
  <section
    :aria-labelledby="`hoje-${id}`"
    :data-bloco="id"
    :data-testid="info.figure ? `bloco-${id}` : `widget-${id}`"
    class="relative transition-none"
    :class="[
      bare ? 'min-w-0' : sectionClass,
      wide ? 'col-span-2' : 'col-span-1',
      editing ? 'outline-2 outline-dashed outline-input' : '',
      dragging ? 'z-10 shadow-xl' : '',
    ]"
  >
    <div
      v-if="editing"
      role="group"
      :aria-label="`Organizar ${label}`"
      class="-mx-2 -mt-2 mb-2 flex flex-wrap items-center"
    >
      <!-- Só para mouse e toque: os botões ao lado fazem o mesmo pelo teclado. -->
      <span
        data-alca
        aria-hidden="true"
        class="grid size-8 cursor-grab touch-none place-items-center rounded-md text-muted-foreground select-none hover:bg-muted active:cursor-grabbing pointer-coarse:size-11"
        @pointerdown="emit('grab', $event)"
      >
        <GripVertical class="pointer-events-none size-5" />
      </span>
      <Button
        :id="`antes-${id}`"
        variant="ghost"
        size="icon-sm"
        :aria-label="`Mover ${label} para antes`"
        :disabled="first"
        @click="emit('move', -1)"
      >
        <ArrowLeft class="size-4" aria-hidden="true" />
      </Button>
      <Button
        :id="`depois-${id}`"
        variant="ghost"
        size="icon-sm"
        :aria-label="`Mover ${label} para depois`"
        :disabled="last"
        @click="emit('move', 1)"
      >
        <ArrowRight class="size-4" aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="`${wide ? 'Estreitar' : 'Alargar'} ${label}`"
        @click="emit('resize')"
      >
        <component
          :is="wide ? FoldHorizontal : UnfoldHorizontal"
          class="size-4"
          aria-hidden="true"
        />
      </Button>
      <Button
        :id="`esconder-${id}`"
        variant="ghost"
        size="icon-sm"
        :aria-label="`Esconder ${label}`"
        @click="emit('hide')"
      >
        <EyeOff class="size-4" aria-hidden="true" />
      </Button>
    </div>

    <div :inert="editing" :class="info.figure ? '' : 'space-y-3'">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2
          :id="`hoje-${id}`"
          class="flex min-w-0 items-center gap-2"
          :class="
            info.figure
              ? 'text-sm font-medium'
              : 'min-h-8 text-lg font-semibold tracking-tight pointer-coarse:min-h-11'
          "
        >
          <ModuleIcon :icon="info.icon" :hue="info.hue" />
          <span class="min-w-0 break-words">{{ label }}</span>
        </h2>
        <RouterLink
          v-if="!info.figure && !editing"
          :to="info.link.to"
          :class="buttonVariants({ variant: 'ghost', size: 'sm' })"
        >
          {{ info.link.label }}
        </RouterLink>
      </div>
      <slot />
      <!-- A área do link cobre o cartão inteiro. -->
      <RouterLink
        v-if="info.figure && !editing"
        :to="info.link.to"
        class="mt-1 inline-block py-1 text-sm font-medium text-primary underline-offset-4 after:absolute after:inset-0 after:rounded-2xl hover:underline"
      >
        {{ info.link.label }}
      </RouterLink>
    </div>
  </section>
</template>
