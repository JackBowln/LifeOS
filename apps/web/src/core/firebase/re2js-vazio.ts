/**
 * No lugar do pacote re2js (47 KB no pacote inicial): o Firestore só o usa em consultas "pipeline"
 * com LIKE ou regex, que o app não faz (ADR-160). Quem passar a usá-las precisa tirar o alias do Vite.
 */
export const RE2JS = {
  compile(): never {
    throw new Error('re2js fica fora do pacote (ADR-160).')
  },
}
