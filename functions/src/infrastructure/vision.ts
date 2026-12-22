import { GoogleAuth } from 'google-auth-library'
import type { VisionReader } from '../application/receipts.service'

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })

interface AnnotateResponse {
  responses?: {
    fullTextAnnotation?: { text?: string }
    error?: { code?: number; message?: string }
  }[]
}

/** Cloud Vision, DOCUMENT_TEXT_DETECTION: 1 unidade por imagem (cota gratuita: 1.000 por mês). */
export function createVisionReader(): VisionReader {
  return {
    async readText(imageBase64) {
      const client = await auth.getClient()
      const res = await client.request<AnnotateResponse>({
        url: 'https://vision.googleapis.com/v1/images:annotate',
        method: 'POST',
        data: {
          requests: [
            {
              image: { content: imageBase64 },
              features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
              imageContext: { languageHints: ['pt'] },
            },
          ],
        },
      })
      const first = res.data.responses?.[0]
      // Só o código do erro vai para o log: nunca o conteúdo da foto.
      if (first?.error) throw new Error(`vision.error.${first.error.code ?? 'unknown'}`)
      return first?.fullTextAnnotation?.text ?? ''
    },
  }
}
