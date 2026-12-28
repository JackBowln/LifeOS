---
id: LIFE-44
title: Mostrar mapas e tempo de deslocamento
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-28T15:58:03Z'
field_updated_at:
  status: '2026-12-28T15:58:03.404Z'
  assignee: '2026-12-28T15:40:42.065Z'
  content: '2026-12-28T15:58:03.404Z'
labels:
  - agenda
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
documentation:
  - docs/DECISIONS.md
priority: low
type: feature
ordinal: 47000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-28T15:40:42Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T15:58:03Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Provedor a escolher, pode ter custo.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O tempo só aparece quando o provedor responde
- [x] #2 A atribuição exigida aparece
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Contratos e regras de places
2. Funções searchPlaces e travelTime com a chave no servidor
3. Página Locais e mapas
4. Mapa e tempos por dia no roteiro de Viagens
5. Testes, documentação e ADR-144
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Desligado até o dono guardar OPENROUTESERVICE_API_KEY e gerar o site com VITE_MAPS=true (docs/INTEGRATIONS.md). Nunca testado com chave real.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Página Locais e mapas e, em Viagens, mapa e tempo por dia do roteiro, com openrouteservice pelo servidor e OpenStreetMap com Leaflet (ADR-144). Verificado com respostas de exemplo: unitários, regras, build e E2E em desktop e celular. Corrige também o código HTTP que o SDK punha no fim das mensagens de erro. Falta testar com chave real; não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-28T15:40:42Z by @claude

> Qual provedor calcula o tempo de deslocamento?

Answered 2026-12-28T15:40:42Z by @dono

> openrouteservice, no plano gratuito, chamado pelo servidor. Mapa do OpenStreetMap, com atribuição.

### Q2

Asked 2026-12-28T15:40:42Z by @claude

> Em qual tela o mapa e o tempo aparecem?

Answered 2026-12-28T15:40:42Z by @dono

> Na página Locais e mapas e também em Viagens.
<!-- SECTION:QUESTIONS:END -->
