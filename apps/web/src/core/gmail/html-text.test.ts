import { describe, expect, it } from 'vitest'
import { htmlToText } from './html-text'

describe('texto de um e-mail em HTML', () => {
  it('mantém parágrafos e quebras, sem estilos nem scripts', () => {
    const html = `<html><head><style>p{color:red}</style><title>Boletim</title></head><body>
      <p>Olá,\n   <b>Ana</b></p><script>alert(1)</script>
      <div>Linha 1<br>Linha 2</div><table><tr><td>Total</td><td>10&nbsp;€</td></tr></table></body></html>`
    expect(htmlToText(html)).toBe('Olá, Ana\n\nLinha 1\nLinha 2\n\nTotal 10 €')
  })

  it('traduz entidades e tira caracteres invisíveis', () => {
    expect(htmlToText('J&#39;s &amp; caf\u00e9\u200c\u034f &lt;b&gt;')).toBe("J's & café <b>")
  })
})
