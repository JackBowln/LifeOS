// Gera os PNGs de ícone do PWA a partir da mesma geometria de public/icon.svg,
// sem dependências externas. Execute: node scripts/generate-icons.mjs
import { deflateSync, crc32 } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../public/icons/', import.meta.url))
const BG = [0x0f, 0x6b, 0x64, 255]
const FG = [255, 255, 255, 255]
const DOT = [0x5e, 0xea, 0xd4, 255]

/** Cor de cada pixel, em coordenadas normalizadas 0..512 (mesma geometria do SVG). */
function pixel(x, y, { rounded, scale }) {
  const u = 256 + (x - 256) / scale
  const v = 256 + (y - 256) / scale
  if (rounded) {
    // Cantos arredondados (rx = 112), somente no ícone "any".
    const r = 112
    const cx = Math.min(Math.max(u, r), 512 - r)
    const cy = Math.min(Math.max(v, r), 512 - r)
    if ((u - cx) ** 2 + (v - cy) ** 2 > r * r) return [0, 0, 0, 0]
  }
  if (u >= 164 && u <= 218 && v >= 124 && v <= 338) return FG
  if (u >= 164 && u <= 284 && v >= 288 && v <= 338) return FG
  if ((u - 368) ** 2 + (v - 144) ** 2 <= 26 * 26) return DOT
  return BG
}

function encodePng(size, opts) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let row = 0; row < size; row++) {
    raw[row * (size * 4 + 1)] = 0 // filtro "none"
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) / size) * 512
      const y = ((row + 0.5) / size) * 512
      const [r, g, b, a] = pixel(x, y, opts)
      const o = row * (size * 4 + 1) + 1 + col * 4
      raw[o] = r
      raw[o + 1] = g
      raw[o + 2] = b
      raw[o + 3] = a
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(td) >>> 0)
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // profundidade de bits
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(OUT, { recursive: true })
const targets = [
  { file: 'icon-192.png', size: 192, rounded: true, scale: 1 },
  { file: 'icon-512.png', size: 512, rounded: true, scale: 1 },
  // Maskable: conteúdo dentro da zona segura (80%) e fundo até as bordas.
  { file: 'icon-512-maskable.png', size: 512, rounded: false, scale: 1.25 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, scale: 1 },
]
for (const t of targets) {
  writeFileSync(OUT + t.file, encodePng(t.size, { rounded: t.rounded, scale: t.scale }))
  console.log('gerado', t.file)
}
