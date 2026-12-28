const BLOCKS = 'address,article,blockquote,div,h1,h2,h3,h4,h5,h6,hr,li,p,pre,section,table,tr'

/**
 * Texto de um HTML de terceiros (ADR-147). O documento do DOMParser é inerte: não roda scripts nem
 * baixa imagens, e só o texto sai daqui.
 */
export function htmlToText(html: string): string {
  const { body } = new DOMParser().parseFromString(html, 'text/html')
  for (const node of body.querySelectorAll('style,script,noscript,template,title')) node.remove()
  const texts = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
  while (texts.nextNode()) {
    const node = texts.currentNode
    if (!node.parentElement?.closest('pre')) {
      node.nodeValue = (node.nodeValue ?? '').replace(/\s+/g, ' ')
    }
  }
  for (const node of body.querySelectorAll('br')) node.replaceWith('\n')
  for (const node of body.querySelectorAll('td,th')) node.append(' ')
  for (const node of body.querySelectorAll(BLOCKS)) {
    node.before('\n')
    node.append('\n')
  }
  return (
    (body.textContent ?? '')
      // Caracteres invisíveis que os boletins usam para esconder texto da prévia.
      .replace(/\u00ad|\u034f|\u200b|\u200c|\ufeff/g, '')
      .replace(/[^\S\n]*\n[^\S\n]*/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
}
