/** Erro previsto: a mensagem já está em PT-BR e pode ir para a tela. */
export class ExpectedError extends Error {}

export class ConflictError extends ExpectedError {
  constructor(message = 'Este item foi alterado em outro lugar. Atualize a tela e tente de novo.') {
    super(message)
    this.name = 'ConflictError'
  }
}

export const OFFLINE_MESSAGE = 'Sem conexão: esta ação precisa de internet.'

export class OfflineError extends ExpectedError {
  constructor() {
    super(OFFLINE_MESSAGE)
    this.name = 'OfflineError'
  }
}
