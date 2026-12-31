---
id: LIFE-121
title: Concluir a lista de compras e dividir o total
status: Done
assignee: []
created_date: '2026-12-31T02:28:56Z'
updated_date: '2026-12-31T11:41:28Z'
field_updated_at:
  status: '2026-12-31T09:47:57.562Z'
  content: '2026-12-31T11:41:28.397Z'
labels:
  - pedido
  - casa
milestone: m-0
dependencies:
  - LIFE-120
priority: high
type: feature
ordinal: 121000
workflow_history:
  - at: '2026-12-31T02:28:56Z'
    status: To Do
  - at: '2026-12-31T09:34:20Z'
    from: To Do
    status: In Progress
  - at: '2026-12-31T09:47:57Z'
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8], dod: [1, 2, 3]}
  - at: '2026-12-31T09:47:57Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Depois do mercado é preciso digitar a compra de novo para dividir o valor. Concluir compra confere os itens, pede o total, quem pagou e quem divide, registra a compra e tira da lista os itens comprados, numa gravação só. Publicar a função depende de autorização. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Concluir compra mostra o que foi e o que não foi comprado antes de pedir o total
- [x] #2 Com o total, quem pagou e quem divide, a compra é registrada e os saldos mudam pelo valor exato
- [x] #3 Os itens comprados saem da lista, e os não comprados continuam nela
- [x] #4 A compra registrada mostra os nomes e as quantidades da lista, também depois de editada
- [x] #5 Clique duplo ou resposta perdida não registra a compra duas vezes
- [x] #6 Se a lista mudar durante a conclusão, nada é gravado e a tela pede nova conferência
- [x] #7 Sem internet, a tela explica que não dá para concluir, e as marcas não se perdem
- [x] #8 Leitor não vê Concluir compra
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Publicado em produção em 2026-12-31, na versão 196b11e (regras do Firestore, função saveCasaPurchase e site). Falta testar em aparelho físico.

Função deleteCasaPurchase também publicada em 2026-12-31, para a exclusão manter os nomes dos itens da lista.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Concluir compra confere a lista, pede o total da nota, quem pagou e quem divide, registra a compra e tira da lista os itens comprados, numa transação só (ADR-153). Também corrigida a mensagem mostrada quando o servidor não responde, e a largura do campo Item no celular (LIFE-120). Verificado com lint, formatação, tipos, testes unitários, regras, build e a suíte E2E completa em desktop e celular emulado. Não publicado: a função saveCasaPurchase vai antes do site. Não testado em aparelho físico.
<!-- SECTION:FINAL_SUMMARY:END -->
