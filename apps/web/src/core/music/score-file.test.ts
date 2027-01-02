import { describe, expect, it } from 'vitest'
import { isScoreName, packScore, unpackScore } from './score-file'

describe('arquivo de partitura', () => {
  it('volta byte a byte e fica menor quando é texto', async () => {
    const bytes = Uint8Array.from({ length: 70_000 }, (_, index) => index % 256)
    const packed = await packScore(bytes)
    expect(packed.length).toBeLessThan(bytes.length)
    expect(await unpackScore(packed)).toEqual(bytes)
  })

  it('aceita MusicXML e Guitar Pro pelo nome', () => {
    for (const name of ['a.musicxml', 'A.MXL', 'a.xml', 'solo.gp5', 'solo.GP', 'solo.gpx'])
      expect(isScoreName(name), name).toBe(true)
    for (const name of ['a.pdf', 'gp5', 'a.gp5.exe']) expect(isScoreName(name), name).toBe(false)
  })
})
