<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { divIcon, featureGroup, map as createMap, marker, tileLayer, control } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Point } from '@lifeos/contracts'

/**
 * Mapa do OpenStreetMap com pontos numerados (ADR-144). Quem abre o mapa pede os quadros ao
 * OpenStreetMap, que vê a região: por isso as telas só o carregam depois de um toque.
 * A lista abaixo do mapa diz o mesmo em texto.
 */
const props = defineProps<{ label: string; points: (Point & { id: string; title: string })[] }>()

const box = useTemplateRef('box')
let map: ReturnType<typeof createMap> | undefined
const pins = featureGroup()

function draw(): void {
  if (!map) return
  pins.clearLayers()
  props.points.forEach((point, index) => {
    marker([point.lat, point.lng], {
      icon: divIcon({ className: 'pino', html: String(index + 1), iconSize: [28, 28] }),
      interactive: false,
      keyboard: false,
    }).addTo(pins)
  })
  if (props.points.length)
    // À esquerda, a folga é maior: os botões de zoom ficam ali e cobririam um ponto.
    map.fitBounds(pins.getBounds(), {
      paddingTopLeft: [68, 32],
      paddingBottomRight: [32, 40],
      maxZoom: 15,
      animate: false,
    })
}

onMounted(() => {
  map = createMap(box.value!, { zoomControl: false, attributionControl: false })
  control.zoom({ zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' }).addTo(map)
  control.attribution({ prefix: false }).addTo(map)
  tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
  }).addTo(map)
  pins.addTo(map)
  draw()
})
watch(() => props.points, draw)
onBeforeUnmount(() => map?.remove())
</script>

<template>
  <div class="space-y-2">
    <!-- `isolate`: as camadas do Leaflet usam z-index alto e passariam por cima das folhas. -->
    <div
      ref="box"
      role="region"
      :aria-label="label"
      class="isolate h-72 w-full overflow-hidden rounded-xl border border-border"
    />
    <ol :aria-label="`Pontos: ${label}`" class="space-y-1 text-sm">
      <li v-for="(point, index) in points" :key="point.id" class="flex gap-2 wrap-anywhere">
        <span class="shrink-0 tabular-nums text-muted-foreground">{{ index + 1 }}.</span
        >{{ point.title }}
      </li>
    </ol>
  </div>
</template>

<style scoped>
:deep(.pino) {
  display: grid;
  place-items: center;
  border: 2px solid #fff;
  border-radius: 9999px;
  background: #1d4ed8;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 600;
}
:deep(.leaflet-control-attribution a) {
  text-decoration: underline;
}
</style>
