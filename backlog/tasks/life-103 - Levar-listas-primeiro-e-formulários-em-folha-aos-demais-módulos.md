---
id: LIFE-103
title: Levar listas primeiro e formulários em folha aos demais módulos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:15Z'
updated_date: '2026-12-26T17:11:46Z'
field_updated_at:
  status: '2026-12-26T17:11:46.535Z'
  assignee: '2026-12-26T16:41:52.212Z'
  content: '2026-12-26T17:11:46.535Z'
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
  - at: '2026-12-26T16:41:52Z'
    from: To Do
    status: In Progress
  - at: '2026-12-26T17:11:46Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
As telas restantes passam a abrir pela lista ou pelo resumo, com criar e editar em folha. Configurações ganha grupos, como os Ajustes do iPhone.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Projetos, Documentos, Finanças, Carreira, Hábitos, Prática, Estudos, Viagens, Folgas, Mapas mentais e Espaços abrem pela lista ou pelo resumo, sem formulário aberto
- [x] #2 Criar e editar nessas telas abre em folha, e salvar mostra o registro na lista
- [x] #3 Hábitos, Prática e Foco permitem o registro do dia sem abrir folha
- [x] #4 Configurações mostra grupos com nome e resumo, e cada grupo abre na própria área, com voltar
- [x] #5 No celular, com um registro em cada tela, nenhuma passa de 3 telas de altura em 393 por 851 px
- [x] #6 Em espaço compartilhado, o leitor vê as listas sem os botões de criar e editar
- [x] #7 Todos os links da paleta de comandos continuam abrindo o registro certo
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Projetos, Documentos, Finanças, Carreira, Hábitos, Prática, Estudos, Viagens, Folgas, Mapas mentais e Espaços abrem pela lista ou pelo resumo, com criar e editar em folha. Carreira ganhou abas e Configurações, grupos com resumo (ADR-139). Nenhum dado, contrato ou regra mudou. Verificado: pnpm check, E2E em desktop e celular, telas alteradas em Firefox e WebKit, ensaio de backup e capturas. Não testado em celular físico. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
