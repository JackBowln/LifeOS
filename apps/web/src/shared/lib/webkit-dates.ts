/**
 * No WebKit, esvaziar por código um campo de data ou hora deixa o formulário inválido, e o envio é
 * bloqueado sem aviso. Esvaziar de novo destrava (ADR-179). O clique vem antes da validação, e o Enter
 * num campo também clica no botão de envio. Data pela metade (`badInput`) continua barrada.
 */
export function unlockEmptyDates(): void {
  document.addEventListener(
    'click',
    ({ target }) => {
      const button = target instanceof Element ? target.closest('button') : null
      if (button?.type !== 'submit' || !button.form) return
      for (const field of button.form.elements) {
        if (!(field instanceof HTMLInputElement) || !['date', 'time'].includes(field.type)) continue
        if (!field.value && !field.validity.badInput) field.value = ''
      }
    },
    true,
  )
}
