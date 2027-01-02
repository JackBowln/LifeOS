import {
  ASSISTANT_DAILY_QUESTIONS,
  CASA_MENU_GUESTS_MAX,
  MCP_ACCESS_MAX,
  type SpaceErrorCode,
} from '@lifeos/contracts'

/** Mensagens em PT-BR exibidas ao usuário. Não incluem dados pessoais. */
const MESSAGES: Record<SpaceErrorCode, string> = {
  'space.not_found': 'Espaço não encontrado.',
  'space.forbidden': 'Você não tem permissão para fazer isso neste espaço.',
  'space.personal_locked': 'Espaços pessoais não aceitam essa ação.',
  'space.last_owner': 'Transfira a propriedade do espaço antes de sair.',
  'space.invalid_target': 'Esta ação não pode ser feita com esse membro.',
  'space.quota_exceeded': 'Você atingiu o limite de espaços compartilhados.',
  'space.target_quota':
    'Essa pessoa já é dona do máximo de espaços compartilhados. Nada foi alterado.',
  'space.name_mismatch': 'O nome digitado não é o deste espaço. Nada foi excluído.',
  'invite.invalid': 'Convite inválido ou inexistente.',
  'invite.expired': 'Este convite expirou. Peça um novo convite.',
  'invite.already_used': 'Este convite já foi usado.',
  'invite.email_mismatch': 'Este convite foi enviado para outro e-mail.',
  'invite.email_unverified': 'Confirme seu e-mail antes de aceitar um convite.',
  'invite.revoked': 'Este convite foi revogado.',
  'invite.limit_reached':
    'Este espaço já tem o máximo de convites pendentes. Revogue um convite para enviar outro.',
  'validation.failed': 'Dados inválidos.',
  'receipt.invalid_image': 'A imagem precisa ser uma foto JPEG ou PNG de até 4 MB.',
  'receipt.quota_exceeded':
    'A leitura automática de fotos atingiu o limite do mês. Cadastre o item manualmente por enquanto.',
  'casa.split_mismatch':
    'A divisão não fecha com o valor da compra. Confira o valor de cada pessoa.',
  'casa.item_invalid': 'Um item tem desconto maior que o próprio valor.',
  'casa.total_invalid': 'O total da compra é alto demais.',
  'casa.extras_invalid':
    'O desconto geral passa do valor dos itens, ou não há item comprado para receber as taxas.',
  'casa.payers_mismatch': 'A soma do que cada pessoa pagou não é igual ao total da compra.',
  'casa.person_invalid': 'Uma das pessoas não existe ou está inativa neste espaço.',
  'casa.group_invalid': 'O casal ou grupo mudou ou foi desativado. Confira quem divide a compra.',
  'casa.version_conflict':
    'Esta compra foi alterada depois que você a abriu. Nada foi gravado. Cancele a edição e abra de novo para ver a versão atual.',
  'casa.list_changed': 'A lista mudou depois da conferência. Nada foi gravado. Confira de novo.',
  'casa.list_missing':
    'Esta lista ainda não chegou à conta, ou foi removida. Tente de novo em instantes.',
  'casa.link_invalid': 'Este link não vale mais.',
  'casa.item_gone': 'Este item saiu da lista.',
  'casa.person_linked': 'Esta pessoa da Casa já está vinculada a uma conta.',
  'casa.account_linked':
    'Sua conta já está vinculada a outra pessoa desta Casa. Desfaça esse vínculo antes.',
  'casa.menu_missing': 'Salve o cardápio desta semana antes de enviar.',
  'casa.guest_left':
    'Esta pessoa saiu da lista. Só ela pode voltar, pelo link do último e-mail que recebeu.',
  'casa.guests_full': `Até ${CASA_MENU_GUESTS_MAX} pessoas sem conta podem receber o cardápio. Remova uma para convidar outra.`,
  'mail.not_configured': 'O envio de e-mail ainda não está configurado.',
  'mail.no_recipients':
    'Ninguém deste espaço recebe o cardápio por e-mail. Cada pessoa liga o seu em Configurações, em E-mails.',
  'mail.sender_unverified':
    'Confirme o seu e-mail em Configurações, em Conta, antes de enviar convites.',
  'mail.quota_exceeded': 'O limite de envios de hoje foi atingido. Tente de novo amanhã.',
  'mail.refused':
    'O serviço de e-mail recusou o envio, e ninguém recebeu. Sem um domínio verificado no Resend, ele só entrega ao dono da conta.',
  'mcp.limit_reached': `Você já tem ${MCP_ACCESS_MAX} acessos. Revogue um para criar outro.`,
  'mcp.record_missing': 'Registro não encontrado neste espaço.',
  'assistant.disabled': 'O assistente está desativado: falta definir o orçamento no servidor.',
  'assistant.off': 'Ligue o assistente antes de usar.',
  'assistant.month_reached':
    'O assistente atingiu o limite de gasto do mês para todo o app. Ele volta no mês que vem.',
  'assistant.day_reached': `Você já usou as ${ASSISTANT_DAILY_QUESTIONS} perguntas de hoje. Volte amanhã.`,
  'assistant.unavailable':
    'O serviço de IA não respondeu. Nada foi gravado. Tente de novo em instantes.',
  'assistant.conversation_full': 'Esta conversa chegou ao limite. Comece uma nova.',
  'assistant.conversation_missing': 'Esta conversa não existe mais.',
  'assistant.capture_missing': 'Esta proposta já foi resolvida.',
  'account.owns_spaces':
    'Você ainda é dono de um espaço compartilhado. Passe a propriedade ou exclua o espaço antes. Nada foi excluído.',
  'account.login_required': 'Entre de novo para confirmar a exclusão. Nada foi excluído.',
  'account.email_mismatch': 'O e-mail digitado não é o desta conta. Nada foi excluído.',
}

/** Erro de regra de negócio. O código é estável; a mensagem é segura para exibir. */
export class DomainError extends Error {
  constructor(readonly code: SpaceErrorCode) {
    super(MESSAGES[code])
    this.name = 'DomainError'
  }
}
