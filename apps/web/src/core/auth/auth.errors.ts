/** Mensagens em PT-BR para erros do Firebase Auth. Nunca exibe códigos técnicos ao usuário. */
const MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'Confira o formato do e-mail.',
  'auth/missing-password': 'Digite sua senha.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/user-disabled': 'Esta conta está desativada. Fale com o suporte.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Tente entrar.',
  'auth/weak-password': 'Use uma senha com pelo menos 8 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
  'auth/network-request-failed': 'Sem conexão. Verifique a internet e tente de novo.',
  'auth/popup-closed-by-user': 'A janela de login foi fechada antes de concluir.',
  'auth/popup-blocked': 'O navegador bloqueou a janela de login. Permita pop-ups e tente de novo.',
  'auth/operation-not-allowed': 'Este método de entrada ainda não está habilitado.',
  'auth/requires-recent-login': 'Entre novamente para confirmar esta ação.',
  'auth/credential-already-in-use':
    'Esta forma de entrada já está ligada a outra conta. Não unimos contas automaticamente.',
  'auth/provider-already-linked': 'Esta forma de entrada já está ligada à sua conta.',
}

const FALLBACK = 'Não foi possível concluir agora. Tente novamente.'

export function authErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code
    if (typeof code === 'string' && code in MESSAGES) return MESSAGES[code] as string
  }
  return FALLBACK
}
