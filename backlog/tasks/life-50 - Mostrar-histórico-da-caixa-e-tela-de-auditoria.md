---
id: LIFE-50
title: Mostrar histórico da caixa e tela de auditoria
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2027-01-01T01:55:57Z'
field_updated_at:
  status: '2027-01-01T00:08:03.925Z'
  assignee: '2026-12-31T23:56:31.249Z'
  content: '2027-01-01T01:55:57.374Z'
labels:
  - seguranca
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP.md
priority: low
type: feature
ordinal: 54000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-31T23:56:31Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T00:08:03Z'
    checked: {ac: [1, 2], dod: [1, 2, 3]}
  - at: '2027-01-01T00:08:03Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Os dados já são gravados, mas sem tela.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A caixa de entrada mostra o histórico do item
- [x] #2 O dono do espaço consulta a auditoria sem dados sensíveis
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Caixa: seção Já tratados e histórico só leitura por item. 2. Função listSpaceAudit, só para o dono, com lista fechada de campos. 3. Atividade do espaço na tela Espaços. 4. Testes, ADR-157 e documentos.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Já tratados na Caixa de entrada, com histórico só para leitura, e Atividade do espaço em Espaços, só para o dono (ADR-157). Corrigido: virar tarefa não gravava a versão anterior. Verificado: 558 E2E em desktop e celular, 234 de regras, unitários e build. Ainda não publicado: índice do Firestore, função listSpaceAudit e site, nesta ordem. Fora: perguntas ao assistente de IA e nomes de quem agiu.

Publicado em 2027-01-01, na versão b375c65: índice do Firestore pronto, função listSpaceAudit (recusa quem não entrou) e site. Não testado em produção com uma conta real.
<!-- SECTION:NOTES:END -->
