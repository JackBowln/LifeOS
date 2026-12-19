/**
 * Regrava a imagem por um canvas. O formato guarda só os pixels, então GPS e demais metadados
 * (EXIF) são descartados, e a orientação é aplicada antes (ADR-063). Não reduz a resolução.
 */
export async function stripImageMetadata(file: Blob): Promise<Blob> {
  return editImage(file, 0)
}

/** Recorte em percentual de cada lado, medido na imagem já girada (ADR-071). */
export interface CropInset {
  top: number
  right: number
  bottom: number
  left: number
}

export const NO_CROP: CropInset = { top: 0, right: 0, bottom: 0, left: 0 }
/** Cada lado vai de 0 a 45%: sobra pelo menos 10% de cada dimensão. */
export const CROP_MAX_PERCENT = 45

function normalizeTurns(quarterTurns: number): number {
  return ((quarterTurns % 4) + 4) % 4
}

/** Tamanho e origem do recorte, em pixels, sobre a imagem girada (`visual*`). */
export function cropRect(
  width: number,
  height: number,
  quarterTurns: number,
  crop: CropInset,
): {
  visualWidth: number
  visualHeight: number
  x: number
  y: number
  width: number
  height: number
} {
  const swap = normalizeTurns(quarterTurns) % 2 === 1
  const visualWidth = swap ? height : width
  const visualHeight = swap ? width : height
  const x = Math.round((visualWidth * crop.left) / 100)
  const y = Math.round((visualHeight * crop.top) / 100)
  const right = Math.round((visualWidth * crop.right) / 100)
  const bottom = Math.round((visualHeight * crop.bottom) / 100)
  return {
    visualWidth,
    visualHeight,
    x,
    y,
    width: Math.max(1, visualWidth - x - right),
    height: Math.max(1, visualHeight - y - bottom),
  }
}

/**
 * `clip-path` para a prévia. A prévia gira a imagem com CSS, e o `clip-path` fica no sistema da
 * imagem antes de girar. Por isso cada lado da prévia pega o lado visual que ele vira.
 */
export function cropClipPath(crop: CropInset, quarterTurns: number): string {
  const turns = normalizeTurns(quarterTurns)
  const sides = [crop.top, crop.right, crop.bottom, crop.left]
  const local = sides.map((_, index) => sides[(index + turns) % 4])
  return `inset(${local.map((value) => `${value}%`).join(' ')})`
}

/** Gira em quartos de volta (1 = 90° no sentido horário) e recorta. Também regrava (sem EXIF). */
export async function editImage(
  file: Blob,
  quarterTurns: number,
  crop: CropInset = NO_CROP,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const rect = cropRect(bitmap.width, bitmap.height, quarterTurns, crop)
    const canvas = document.createElement('canvas')
    canvas.width = rect.width
    canvas.height = rect.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas-indisponivel')
    context.translate(-rect.x, -rect.y)
    context.translate(rect.visualWidth / 2, rect.visualHeight / 2)
    context.rotate((normalizeTurns(quarterTurns) * Math.PI) / 2)
    context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, file.type, 0.92),
    )
    if (!blob) throw new Error('codificacao-falhou')
    return blob
  } finally {
    bitmap.close()
  }
}

/** Lado maior da miniatura da galeria, em pixels. */
export const THUMB_MAX_SIDE = 320

/** Tamanho da miniatura: o lado maior vai até `max`. Nunca aumenta a imagem. */
export function thumbSize(
  width: number,
  height: number,
  max: number,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** Miniatura JPEG para a galeria. Redesenhada num canvas, então sem EXIF; fundo branco no lugar da transparência. */
export async function makeThumbnail(file: Blob, max = THUMB_MAX_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const size = thumbSize(bitmap.width, bitmap.height, max)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas-indisponivel')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, size.width, size.height)
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.8),
    )
    if (!blob) throw new Error('codificacao-falhou')
    return blob
  } finally {
    bitmap.close()
  }
}
