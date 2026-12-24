---
id: LIFE-97
title: Criar diálogos, avisos e desfazer próprios do app
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:14Z'
updated_date: '2026-12-24T15:32:26Z'
field_updated_at:
  status: '2026-12-24T15:32:26.720Z'
  assignee: '2026-12-24T15:04:43.493Z'
  content: '2026-12-24T15:32:26.720Z'
labels:
  - pedido
  - design
milestone: m-0
dependencies:
  - LIFE-96
priority: high
type: feature
ordinal: 97000
workflow_history:
  - at: '2026-12-24T12:56:14Z'
    status: To Do
  - at: '2026-12-24T15:04:43Z'
    from: To Do
    status: In Progress
  - at: '2026-12-24T15:32:26Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Troca as caixas de confirmação do navegador por diálogos do app, mostra os avisos em um lugar fixo e oferece Desfazer depois de excluir. Cria a folha usada por todas as telas para criar e editar.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Nenhuma tela usa a caixa de confirmação do navegador; o aviso do navegador ao fechar a aba com texto não salvo continua
- [x] #2 O diálogo de confirmação diz o que será perdido, foca o botão de cancelar e fecha com Esc sem executar a ação
- [x] #3 Depois de mandar algo para a lixeira, um aviso oferece Desfazer por 8 segundos, e Desfazer traz o registro de volta
- [x] #4 Excluir uma sessão de Prática, que é definitivo, pede confirmação antes
- [x] #5 Se a gravação falhar, o aviso diz que falhou e não oferece Desfazer
- [x] #6 Fechar uma folha com algo digitado pergunta antes de descartar, também ao arrastar para baixo ou voltar no navegador
- [x] #7 No celular a folha sobe de baixo e, com o teclado aberto, o campo em foco e o botão de salvar continuam alcançáveis
- [x] #8 Diálogos, avisos e folha funcionam com teclado e passam no axe nos dois temas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Confirmação, aviso com Desfazer por 8 s e folha de formulário próprios (ADR-132). Todas as confirmações do navegador foram trocadas e o lint proíbe novas; o aviso ao fechar a aba continua. Documentos é a primeira tela com folha. O atalho da busca não abre por baixo de uma folha ou pergunta. Verificado: pnpm check, E2E em desktop e celular (com a LIFE-105 junto) e WebKit desktop nos fluxos novos. Critério 7 conferido com a tela em pouca altura; o teclado real do iPhone fica para a LIFE-55. Lixeira sem tela em alguns tipos: LIFE-106.
<!-- SECTION:FINAL_SUMMARY:END -->
