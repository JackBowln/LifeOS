---
id: LIFE-82
title: Importar o cardápio do texto do e-mail semanal
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T22:25:43Z'
updated_date: '2027-01-02T04:28:44Z'
field_updated_at:
  status: '2027-01-02T04:28:44.970Z'
  assignee: '2027-01-02T04:23:35.131Z'
  content: '2027-01-02T04:28:44.970Z'
labels:
  - casa
milestone: m-2
dependencies:
  - LIFE-63
priority: low
type: feature
ordinal: 82000
workflow_history:
  - at: '2026-12-22T22:25:43Z'
    status: To Do
  - at: '2027-01-02T04:23:35Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:28:44Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Na Casa 6, o cardápio entrava colando o texto do e-mail da rotina de sexta-feira. A LIFE-63 só aceita digitar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Colar o texto do e-mail preenche dias, ingredientes e preparações para revisão
- [x] #2 Nada é salvo antes de confirmar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Colar o texto do e-mail semanal preenche a semana, os pratos, os ingredientes e as preparações no formulário do cardápio. Nada é gravado até Salvar cardápio; o que o texto não traz fica como estava. Lê os três formatos do importador da Casa 6. Testado com textos de exemplo, não com um e-mail real. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
