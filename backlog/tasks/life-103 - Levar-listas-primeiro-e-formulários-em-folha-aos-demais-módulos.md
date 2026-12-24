---
id: LIFE-103
title: Levar listas primeiro e formulários em folha aos demais módulos
status: To Do
assignee: []
created_date: '2026-12-24T12:56:15Z'
labels:
  - pedido
  - design
milestone: m-1
dependencies:
  - LIFE-96
  - LIFE-97
  - LIFE-98
priority: medium
type: enhancement
ordinal: 103000
workflow_history:
  - at: '2026-12-24T12:56:15Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
As telas restantes passam a abrir pela lista ou pelo resumo, com criar e editar em folha. Configurações ganha grupos, como os Ajustes do iPhone.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Projetos, Documentos, Finanças, Carreira, Hábitos, Prática, Estudos, Viagens, Folgas, Mapas mentais e Espaços abrem pela lista ou pelo resumo, sem formulário aberto
- [ ] #2 Criar e editar nessas telas abre em folha, e salvar mostra o registro na lista
- [ ] #3 Hábitos, Prática e Foco permitem o registro do dia sem abrir folha
- [ ] #4 Configurações mostra grupos com nome e resumo, e cada grupo abre na própria área, com voltar
- [ ] #5 No celular, com um registro em cada tela, nenhuma passa de 3 telas de altura em 393 por 851 px
- [ ] #6 Em espaço compartilhado, o leitor vê as listas sem os botões de criar e editar
- [ ] #7 Todos os links da paleta de comandos continuam abrindo o registro certo
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
