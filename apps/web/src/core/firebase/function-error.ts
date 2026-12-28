/** Mensagem que a função enviou. O SDK acrescenta o código HTTP no fim: "Mensagem. [503]". */
export function functionMessage(error: Error): string {
  return error.message.replace(/ \[\d{3}\]$/, '')
}
