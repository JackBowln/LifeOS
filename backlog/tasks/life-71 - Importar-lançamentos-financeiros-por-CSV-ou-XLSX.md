---
id: LIFE-71
title: Importar lançamentos financeiros por CSV ou XLSX
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:47:26Z'
updated_date: '2027-01-02T03:55:40Z'
field_updated_at:
  status: '2027-01-02T03:55:40.100Z'
  assignee: '2027-01-02T03:49:20.049Z'
  content: '2027-01-02T03:55:40.100Z'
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
  - at: '2027-01-02T03:49:20Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T03:55:40Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Evita digitar extratos linha a linha. A leitura de CSV e XLSX já existe nas coleções e deve ser reaproveitada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível escolher qual coluna é data, valor, descrição e categoria
- [x] #2 A prévia mostra erros por linha e nada é gravado antes da confirmação
- [x] #3 Valores com vírgula ou ponto decimal viram centavos exatos
- [x] #4 Possíveis duplicatas são sinalizadas e o usuário decide
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Em Finanças, Importar extrato: CSV ou XLSX lido no aparelho, colunas sugeridas e trocáveis, erros por linha, possíveis repetidos desmarcados e gravação em lote só depois da confirmação. Valor ambíguo vira erro, nunca palpite. Testado com arquivos de teste, não com extrato real. Fora: débito e crédito em colunas separadas, .xls, PDF e OFX. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
