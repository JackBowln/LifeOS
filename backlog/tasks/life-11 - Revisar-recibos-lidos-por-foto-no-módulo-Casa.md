---
id: LIFE-11
title: Revisar recibos lidos por foto no módulo Casa
status: To Do
assignee: []
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T17:06:25Z'
field_updated_at:
  content: '2026-12-22T17:06:25.870Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies: []
references:
  - docs/CASA_PARIDADE.md
  - functions/src/endpoints/receipts.ts
  - apps/web/src/modules/casa/CasaPage.vue
  - functions/src/application/casa.service.ts
priority: medium
type: feature
ordinal: 12000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T17:06:25Z'
    checked: {ac: [2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A tela já existe (ADR-085): em Compras > Nova compra, a foto autorizada preenche os itens para revisão. Falta: (1) evitar compra duplicada, porque CasaPage.vue gera um purchaseId novo a cada envio e não bloqueia o botão durante a gravação; o servidor só reconhece o reenvio com o mesmo id; (2) testar na tela o preenchimento e a edição do rascunho com resposta simulada; (3) testar uma nota real em produção.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A foto do recibo preenche um rascunho de compra editável
- [x] #2 O consentimento é pedido antes do envio
- [ ] #3 Nada é gravado sem confirmação e reenviar não duplica a compra
- [ ] #4 Uma nota real foi testada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
