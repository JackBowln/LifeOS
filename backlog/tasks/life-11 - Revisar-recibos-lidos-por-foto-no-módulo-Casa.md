---
id: LIFE-11
title: Revisar recibos lidos por foto no módulo Casa
status: To Do
assignee: []
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.280Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies: []
references:
  - docs/CASA_PARIDADE.md
  - functions/src/endpoints/receipts.ts
priority: medium
type: feature
ordinal: 12000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A função readReceipt está ativa (ADR-083), mas nenhuma tela a usa.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A foto do recibo preenche um rascunho de compra editável
- [ ] #2 O consentimento é pedido antes do envio
- [ ] #3 Nada é gravado sem confirmação e reenviar não duplica a compra
- [ ] #4 Uma nota real foi testada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
