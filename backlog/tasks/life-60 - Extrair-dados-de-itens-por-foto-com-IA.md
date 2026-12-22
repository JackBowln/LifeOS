---
id: LIFE-60
title: Extrair dados de itens por foto com IA
status: To Do
assignee: []
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T16:33:14Z'
field_updated_at:
  content: '2026-12-22T16:33:14.032Z'
labels:
  - pedido
  - colecoes
milestone: m-2
dependencies:
  - LIFE-59
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 11000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A captura, o giro e o recorte já existem. Falta a extração por IA. Texto na foto é dado, nunca instrução.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Código de barras, ISBN e catálogos são tentados antes da IA
- [ ] #2 A imagem só é enviada com consentimento e para um único provedor configurável
- [ ] #3 A saída é validada pelo contrato da coleção e mostra origem e incerteza por campo
- [ ] #4 Nada é gravado antes da revisão, com aviso de duplicatas
- [ ] #5 Sem chave, orçamento ou rede, a edição manual continua disponível
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
