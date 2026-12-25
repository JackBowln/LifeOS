<script setup lang="ts">
import type { Component } from 'vue'
import { Ellipsis } from 'lucide-vue-next'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import Button from './Button.vue'

/** Menu "…" com as ações secundárias de uma linha ou cartão (ADR-132). */
defineProps<{
  /** Nome para leitores de tela, com o registro: "Mais ações de CNH". */
  label: string
  disabled?: boolean
  items: { label: string; icon?: Component; destructive?: boolean; run: () => unknown }[]
}>()
/** Outro botão no lugar do "…". */
defineSlots<{ default?(): unknown }>()
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child :disabled="disabled">
      <slot>
        <Button variant="ghost" size="icon-sm" :aria-label="label" :disabled="disabled">
          <Ellipsis class="size-4" aria-hidden="true" />
        </Button>
      </slot>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        :side-offset="4"
        :collision-padding="8"
        class="z-50 min-w-44 rounded-xl border border-border bg-popover p-1 text-sm text-popover-foreground shadow-lg"
      >
        <DropdownMenuItem
          v-for="item in items"
          :key="item.label"
          class="flex min-h-9 cursor-default items-center gap-2 rounded-lg px-3 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground pointer-coarse:min-h-11"
          :class="item.destructive ? 'text-destructive' : ''"
          @select="item.run()"
        >
          <component :is="item.icon" v-if="item.icon" class="size-4" aria-hidden="true" />
          {{ item.label }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
