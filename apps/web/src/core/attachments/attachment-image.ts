/**
 * Regrava a imagem por um canvas. O formato guarda só os pixels, então GPS e demais metadados
 * (EXIF) são descartados, e a orientação é aplicada antes (ADR-063). Não reduz a resolução.
 */
export async function stripImageMetadata(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas-indisponivel')
    context.drawImage(bitmap, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, file.type, 0.92),
    )
    if (!blob) throw new Error('codificacao-falhou')
    return blob
  } finally {
    bitmap.close()
  }
}
