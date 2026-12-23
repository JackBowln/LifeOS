---
id: LIFE-28
title: Usar o Discogs como fonte de metadados
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T13:03:03Z'
field_updated_at:
  status: '2026-12-23T13:03:03.707Z'
  assignee: '2026-12-23T12:48:24.219Z'
  content: '2026-12-23T13:03:03.707Z'
labels:
  - conexoes
  - colecoes
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 31000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T12:48:24Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T13:03:03Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Fonte opcional para coleções, nunca reprodutor. Precisa de token.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A consulta preenche campos só após confirmação
- [x] #2 O token fica apenas no servidor
- [x] #3 A atribuição exigida aparece
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Com um código de barras válido, Coleções busca discos no Discogs pela conta conectada, lista as prensagens e preenche o formulário só depois da escolha (ADR-114). Token e assinatura ficam na função discogsSearch. Cada resultado e cada item salvo mostram a atribuição com link. Corrigida a tabela de itens, que alargava a página no celular. Verificado: pnpm check, 157 testes de regras, 340 E2E em desktop e celular e 170 no WebKit, com resposta de exemplo do Discogs. Não verificado: Discogs real, texto oficial dos termos (o site recusou a leitura automática), Firefox e produção. Exige publicar regras, funções e site.
<!-- SECTION:FINAL_SUMMARY:END -->
