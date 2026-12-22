<script setup lang="ts">
import type { SimpleMethod, SplitFields } from '@/core/casa/casa.form'
import { fieldClass } from '@/shared/ui/field.variants'

/** Valores por pessoa da forma de divisão escolhida (compra inteira ou um item). */
defineProps<{ idPrefix: string; people: { id: string; name: string }[] }>()
const fields = defineModel<SplitFields>({ required: true })

const WEIGHT_LABEL = { percentage: 'Percentual', fixed: 'Valor', combo: 'Valor fixo' } as const
const PART_LABEL = { quantity: 'Quantidade', weight: 'Peso', combo: 'Partes' } as const
const labelIn = (labels: Partial<Record<SimpleMethod, string>>) => labels[fields.value.method]
</script>

<template>
  <div v-if="fields.method !== 'equal'" class="space-y-2">
    <p v-if="fields.method === 'combo'" class="text-xs text-muted-foreground">
      Cada pessoa paga o valor fixo dela. O que sobra é dividido pelas partes: quem tem 2 paga o
      dobro de quem tem 1.
    </p>
    <div class="flex flex-wrap gap-3">
      <template v-for="person in people" :key="person.id">
        <div v-if="labelIn(WEIGHT_LABEL)" class="space-y-1">
          <label :for="`${idPrefix}-peso-${person.id}`" class="text-xs text-muted-foreground"
            >{{ labelIn(WEIGHT_LABEL) }} de {{ person.name }}</label
          >
          <input
            :id="`${idPrefix}-peso-${person.id}`"
            v-model="fields.weights[person.id]"
            inputmode="decimal"
            :class="fieldClass"
            class="w-32"
          />
        </div>
        <div v-if="labelIn(PART_LABEL)" class="space-y-1">
          <label :for="`${idPrefix}-parte-${person.id}`" class="text-xs text-muted-foreground"
            >{{ labelIn(PART_LABEL) }} de {{ person.name }}</label
          >
          <input
            :id="`${idPrefix}-parte-${person.id}`"
            v-model="fields.parts[person.id]"
            inputmode="decimal"
            :class="fieldClass"
            class="w-32"
          />
        </div>
      </template>
    </div>
  </div>
</template>
