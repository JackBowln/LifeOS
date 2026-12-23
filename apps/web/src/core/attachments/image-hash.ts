/**
 * Impressão da imagem (ADR-112): 64 bits que dizem, numa grade de 9 x 8, se cada ponto é mais claro
 * que o vizinho da direita. Muda pouco quando a foto é regravada ou reduzida. Não permite refazer a foto.
 */
const COLUMNS = 9
const ROWS = 8
/** Cada ponto da grade é a média de um quadro deste lado. */
const CELL = 8
/** Diferença mínima de brilho na grade. Abaixo disso, a imagem é lisa e pareceria com qualquer outra lisa. */
const MIN_RANGE = 16

/** Recebe o brilho (0 a 255) dos 72 pontos, linha a linha. Imagem lisa não tem impressão. */
export function hashOfGrid(grid: readonly number[]): string | undefined {
  if (Math.max(...grid) - Math.min(...grid) < MIN_RANGE) return undefined
  let bits = ''
  for (let row = 0; row < ROWS; row += 1)
    for (let column = 0; column < COLUMNS - 1; column += 1) {
      const at = row * COLUMNS + column
      bits += grid[at]! > grid[at + 1]! ? '1' : '0'
    }
  return BigInt(`0b${bits}`).toString(16).padStart(16, '0')
}

export function hashDistance(a: string, b: string): number {
  return (BigInt(`0x${a}`) ^ BigInt(`0x${b}`)).toString(2).replaceAll('0', '').length
}

export async function imageHash(file: Blob): Promise<string | undefined> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = COLUMNS * CELL
    canvas.height = ROWS * CELL
    const context = canvas.getContext('2d')
    if (!context) return undefined
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    const grid = new Array<number>(COLUMNS * ROWS).fill(0)
    for (let y = 0; y < canvas.height; y += 1)
      for (let x = 0; x < canvas.width; x += 1) {
        const at = (y * canvas.width + x) * 4
        const light = 0.299 * data[at]! + 0.587 * data[at + 1]! + 0.114 * data[at + 2]!
        grid[Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL)]! += light / CELL ** 2
      }
    return hashOfGrid(grid)
  } finally {
    bitmap.close()
  }
}
