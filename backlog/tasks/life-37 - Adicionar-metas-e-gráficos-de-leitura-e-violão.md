---
id: LIFE-37
title: Adicionar metas e gráficos de leitura e violão
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-23T23:32:59Z'
field_updated_at:
  status: '2026-12-23T23:32:59.862Z'
  assignee: '2026-12-23T23:24:23.032Z'
  content: '2026-12-23T23:32:59.862Z'
labels:
  - evolucao
  - musica
milestone: m-2
dependencies:
  - LIFE-36
references:
  - docs/ROADMAP.md
priority: low
type: feature
ordinal: 39000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-23T23:24:23Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T23:32:59Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível definir metas
- [x] #2 Há gráfico de progresso
- [x] #3 A prática de violão pode apontar para uma música do repertório
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Prática ganhou meta semanal em minutos para leitura e para violão, gráfico das últimas 8 semanas com a linha da meta e item de violão ligado a uma música guardada (ADR-125). Corrigido junto: os formulários da Prática apagavam o que fosse digitado antes da confirmação do servidor. Verificado: lint, formato, tipos, unidade, build, 174 testes de regras, 372 E2E em desktop e celular e, após a correção, E2E de Prática 5 vezes em Chromium, celular e WebKit. Limites: meta só em minutos, sem histórico de metas nem aviso. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
