/**
 * Mensagem que a função enviou. O SDK acrescenta o código HTTP no fim: "Mensagem. [503]". Quando a
 * resposta nem chega, ele só diz "internal [0]", que não serve para a tela.
 */
export function functionMessage(error: Error): string {
  const message = error.message.replace(/ \[(\d{3}|0)\]$/, '')
  return message === 'internal'
    ? 'Não houve resposta do servidor. Confira a internet e tente de novo.'
    : message
}
