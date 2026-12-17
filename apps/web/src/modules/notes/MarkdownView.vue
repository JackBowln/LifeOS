<script setup lang="ts">
import { computed } from 'vue'
import { markdownBlocks, type Run } from '@/core/organization/markdown'

/** Desenha Markdown como elementos de texto: nada é interpretado como HTML. */
const props = defineProps<{ source: string }>()
const blocks = computed(() => markdownBlocks(props.source))

function key(runs: Run[], index: number): string {
  return `${index}-${runs
    .map((run) => run.text)
    .join('')
    .slice(0, 12)}`
}
</script>

<template>
  <div class="space-y-3 break-words text-sm leading-relaxed">
    <template v-for="(block, index) in blocks" :key="index">
      <h2 v-if="block.kind === 'heading' && block.level === 1" class="text-xl font-semibold">
        <template v-for="(run, i) in block.runs" :key="i">
          <a
            v-if="run.href"
            :href="run.href"
            rel="noopener noreferrer"
            target="_blank"
            class="underline underline-offset-4"
            >{{ run.text }}</a
          >
          <span v-else>{{ run.text }}</span>
        </template>
      </h2>
      <h3 v-else-if="block.kind === 'heading' && block.level === 2" class="text-lg font-semibold">
        <template v-for="(run, i) in block.runs" :key="i">
          <a
            v-if="run.href"
            :href="run.href"
            rel="noopener noreferrer"
            target="_blank"
            class="underline underline-offset-4"
            >{{ run.text }}</a
          >
          <span v-else>{{ run.text }}</span>
        </template>
      </h3>
      <h4 v-else-if="block.kind === 'heading'" class="font-semibold">
        <template v-for="(run, i) in block.runs" :key="i">
          <a
            v-if="run.href"
            :href="run.href"
            rel="noopener noreferrer"
            target="_blank"
            class="underline underline-offset-4"
            >{{ run.text }}</a
          >
          <span v-else>{{ run.text }}</span>
        </template>
      </h4>
      <ul v-else-if="block.kind === 'list'" class="list-disc space-y-1 pl-5">
        <li v-for="(item, i) in block.items" :key="key(item, i)">
          <template v-for="(run, j) in item" :key="j">
            <a
              v-if="run.href"
              :href="run.href"
              rel="noopener noreferrer"
              target="_blank"
              class="underline underline-offset-4"
              >{{ run.text }}</a
            >
            <strong v-else-if="run.bold">{{ run.text }}</strong>
            <em v-else-if="run.italic">{{ run.text }}</em>
            <code v-else-if="run.code" class="rounded bg-muted px-1 font-mono text-xs">{{
              run.text
            }}</code>
            <span v-else>{{ run.text }}</span>
          </template>
        </li>
      </ul>
      <pre
        v-else-if="block.kind === 'code'"
        class="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre"
        >{{ block.text }}</pre>
      <p v-else>
        <template v-for="(run, i) in block.runs" :key="i">
          <a
            v-if="run.href"
            :href="run.href"
            rel="noopener noreferrer"
            target="_blank"
            class="underline underline-offset-4"
            >{{ run.text }}</a
          >
          <strong v-else-if="run.bold">{{ run.text }}</strong>
          <em v-else-if="run.italic">{{ run.text }}</em>
          <code v-else-if="run.code" class="rounded bg-muted px-1 font-mono text-xs">{{
            run.text
          }}</code>
          <span v-else>{{ run.text }}</span>
        </template>
      </p>
    </template>
  </div>
</template>
