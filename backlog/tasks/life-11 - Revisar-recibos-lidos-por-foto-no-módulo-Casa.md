---
id: LIFE-11
title: Revisar recibos lidos por foto no módulo Casa
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T21:12:55Z'
field_updated_at:
  status: '2026-12-22T21:10:59.341Z'
  assignee: '2026-12-22T21:10:59.341Z'
  content: '2026-12-22T21:12:55.217Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies:
  - LIFE-58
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
  - at: '2026-12-22T17:14:17Z'
    checked: {ac: [1, 3]}
  - at: '2026-12-22T21:10:59Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T21:12:55Z'
    checked: {dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A tela existe (ADR-085): em Compras > Nova compra, a foto autorizada preenche os itens para revisão. A duplicação ao reenviar foi corrigida na LIFE-75, e o preenchimento está coberto por E2E com resposta simulada. Falta só testar uma nota real em produção.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A foto do recibo preenche um rascunho de compra editável
- [x] #2 O consentimento é pedido antes do envio
- [x] #3 Nada é gravado sem confirmação e reenviar não duplica a compra
- [ ] #4 Uma nota real foi testada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Foto reduzida no aparelho antes do envio (até 3000 px, JPEG, sem metadados): foto de celular acima de 4 MB era recusada. Falta só o critério 4. O formulário de compra exige uma pessoa cadastrada, e em produção isso depende das regras (LIFE-58). Risco a observar no teste: o analisador lê item e preço na mesma linha; se o Vision devolver as colunas separadas, os itens não serão reconhecidos.
<!-- SECTION:NOTES:END -->
