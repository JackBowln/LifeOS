import { isValidBarcode } from '@lifeos/contracts'

/** Leitor de código do próprio navegador. Nem todos têm: quem chama mantém a digitação. */
interface Detector {
  detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>
}
type DetectorConstructor = new (options: { formats: string[] }) => Detector

export const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window

export function createBarcodeDetector(): Detector {
  const { BarcodeDetector } = window as unknown as { BarcodeDetector: DetectorConstructor }
  return new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] })
}

/** Código válido numa foto, ou nulo: sem leitor, sem código ou com dígito verificador errado. */
export async function readBarcode(photo: Blob): Promise<string | null> {
  if (!hasBarcodeDetector) return null
  try {
    const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' })
    try {
      const found = await createBarcodeDetector().detect(bitmap)
      return found.map((entry) => entry.rawValue).find(isValidBarcode) ?? null
    } finally {
      bitmap.close()
    }
  } catch {
    return null
  }
}
