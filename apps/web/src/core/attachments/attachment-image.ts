/**
 * Regrava a imagem por um canvas. O formato guarda só os pixels, então GPS e demais metadados
 * (EXIF) são descartados, e a orientação é aplicada antes (ADR-063). Não reduz a resolução.
 */
export async function stripImageMetadata(file: Blob): Promise<Blob> {
  return redraw(file, 0)
}

/** Gira em quartos de volta (1 = 90° no sentido horário). Também regrava, então não guarda EXIF. */
export async function rotateImage(file: Blob, quarterTurns: number): Promise<Blob> {
  return redraw(file, quarterTurns)
}

async function redraw(file: Blob, quarterTurns: number): Promise<Blob> {
  const turns = ((quarterTurns % 4) + 4) % 4
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const swap = turns % 2 === 1
    const canvas = document.createElement('canvas')
    canvas.width = swap ? bitmap.height : bitmap.width
    canvas.height = swap ? bitmap.width : bitmap.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas-indisponivel')
    context.translate(canvas.width / 2, canvas.height / 2)
    context.rotate((turns * Math.PI) / 2)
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
