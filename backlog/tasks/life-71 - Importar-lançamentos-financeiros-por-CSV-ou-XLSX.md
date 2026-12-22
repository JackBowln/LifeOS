---
id: LIFE-71
title: Importar lançamentos financeiros por CSV ou XLSX
status: To Do
assignee: []
created_date: '2026-12-22T16:47:26Z'
labels:
  - pedido
  - financas
milestone: m-2
dependencies: []
references:
  - LifeOS_Prompt_Mestre.md
  - apps/web/src/core/organization/csv.ts
  - apps/web/src/core/organization/xlsx-import.ts
priority: low
type: feature
ordinal: 71000
workflow_history:
  - at: '2026-12-22T16:47:26Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Evita digitar extratos linha a linha. A leitura de CSV e XLSX já existe nas coleções e deve ser reaproveitada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 É possível escolher qual coluna é data, valor, descrição e categoria
- [ ] #2 A prévia mostra erros por linha e nada é gravado antes da confirmação
- [ ] #3 Valores com vírgula ou ponto decimal viram centavos exatos
- [ ] #4 Possíveis duplicatas são sinalizadas e o usuário decide
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
