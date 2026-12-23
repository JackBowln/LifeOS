<script setup lang="ts">
import { ref, watch } from 'vue'
import { isValidBarcode, type DiscogsRelease } from '@lifeos/contracts'
import { discogsSearch, IntegrationApiError } from '@/core/integrations/integrations.api'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass } from '@/shared/ui/section.variants'
import DiscogsCredit from './DiscogsCredit.vue'

/**
 * Discos por código de barras (ADR-114). Só mostra o que achou: quem preenche o formulário é a
 * escolha da pessoa, e gravar continua sendo outro passo.
 */
const props = defineProps<{ barcode: string; disabled: boolean }>()
const emit = defineEmits<{ use: [release: DiscogsRelease] }>()

const loading = ref(false)
const releases = ref<DiscogsRelease[]>([])
const message = ref<string | null>(null)

function clear(): void {
  loading.value = false
  releases.value = []
  message.value = null
}

// Mudou o código: o resultado anterior não vale mais.
watch(() => props.barcode, clear)

async function search(): Promise<void> {
  const code = props.barcode
  clear()
  loading.value = true
  let found: DiscogsRelease[] = []
  let failure: string | null = null
  try {
    found = await discogsSearch(code)
    if (found.length === 0) failure = 'Não encontramos este código no Discogs. Preencha à mão.'
  } catch (error) {
    failure =
      error instanceof IntegrationApiError ? error.message : 'Não foi possível consultar agora.'
  }
  if (code !== props.barcode) return
  loading.value = false
  releases.value = found
  message.value = failure
}

function use(release: DiscogsRelease): void {
  clear()
  emit('use', release)
}

function detailsOf(release: DiscogsRelease): string {
  return [
    release.year,
    release.country,
    release.label,
    release.catalogNumber,
    release.formats.join(', '),
  ]
    .filter(Boolean)
    .join(' · ')
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        :disabled="!isValidBarcode(barcode) || loading || disabled"
        @click="search"
      >
        Buscar no Discogs
      </Button>
      <span v-if="loading" role="status" class="text-sm text-muted-foreground">Consultando…</span>
    </div>
    <p v-if="message" role="alert" class="text-sm text-muted-foreground">{{ message }}</p>
    <section v-if="releases.length" class="space-y-2" aria-label="Discos encontrados">
      <ul :class="ruledListClass">
        <li
          v-for="release in releases"
          :key="release.id"
          class="flex flex-wrap items-start justify-between gap-2 py-2"
        >
          <div class="min-w-0 text-sm">
            <p class="break-words">
              <strong>{{ release.title }}</strong>
              <template v-if="release.artist"> · {{ release.artist }}</template>
            </p>
            <p class="break-words text-muted-foreground">{{ detailsOf(release) }}</p>
            <DiscogsCredit :id="release.id" />
          </div>
          <Button
            size="sm"
            :aria-label="`Usar ${release.title}, ${detailsOf(release)}`"
            @click="use(release)"
            >Usar</Button
          >
        </li>
      </ul>
      <Button variant="ghost" size="sm" @click="clear">Descartar</Button>
    </section>
    <p lang="en" class="text-xs text-muted-foreground">
      This application uses Discogs' API but is not affiliated with, sponsored or endorsed by
      Discogs. 'Discogs' is a trademark of Zink Media, LLC.
    </p>
  </div>
</template>
