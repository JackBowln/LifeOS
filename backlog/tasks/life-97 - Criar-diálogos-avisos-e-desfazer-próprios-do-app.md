---
id: LIFE-97
title: Criar diálogos, avisos e desfazer próprios do app
status: To Do
assignee: []
created_date: '2026-12-24T12:56:14Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Troca as caixas de confirmação do navegador por diálogos do app, mostra os avisos em um lugar fixo e oferece Desfazer depois de excluir. Cria a folha usada por todas as telas para criar e editar.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Nenhuma tela usa a caixa de confirmação do navegador; o aviso do navegador ao fechar a aba com texto não salvo continua
- [ ] #2 O diálogo de confirmação diz o que será perdido, foca o botão de cancelar e fecha com Esc sem executar a ação
- [ ] #3 Depois de mandar algo para a lixeira, um aviso oferece Desfazer por 8 segundos, e Desfazer traz o registro de volta
- [ ] #4 Excluir uma sessão de Prática, que é definitivo, pede confirmação antes
- [ ] #5 Se a gravação falhar, o aviso diz que falhou e não oferece Desfazer
- [ ] #6 Fechar uma folha com algo digitado pergunta antes de descartar, também ao arrastar para baixo ou voltar no navegador
- [ ] #7 No celular a folha sobe de baixo e, com o teclado aberto, o campo em foco e o botão de salvar continuam alcançáveis
- [ ] #8 Diálogos, avisos e folha funcionam com teclado e passam no axe nos dois temas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
