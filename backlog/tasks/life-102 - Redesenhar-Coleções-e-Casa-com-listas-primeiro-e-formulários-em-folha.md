---
id: LIFE-102
title: Redesenhar Coleções e Casa com listas primeiro e formulários em folha
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:15Z'
updated_date: '2026-12-26T15:03:21Z'
field_updated_at:
  status: '2026-12-26T15:03:21.338Z'
  assignee: '2026-12-26T14:27:41.047Z'
  content: '2026-12-26T15:03:21.338Z'
labels:
  - pedido
  - design
milestone: m-1
dependencies:
  - LIFE-96
  - LIFE-97
  - LIFE-98
  - LIFE-99
priority: medium
type: enhancement
ordinal: 102000
workflow_history:
  - at: '2026-12-24T12:56:15Z'
    status: To Do
  - at: '2026-12-26T14:27:41Z'
    from: To Do
    status: In Progress
  - at: '2026-12-26T15:03:21Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Coleções abre pelas coleções e seus itens, com carrossel de fotos, e Casa abre pelo que precisa de atenção. Criar e editar passam para folhas, sem mudar cálculos nem dados.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Coleções abre pela lista de coleções; Nova coleção, Cadastrar por foto, campos e armazenamento saem da página principal, mas continuam a no máximo dois toques
- [x] #2 Uma coleção com fotos mostra um carrossel com as imagens mais recentes, e tocar em uma abre o item
- [x] #3 Criar e editar item abre em folha, com foto, catálogo e código de barras funcionando dentro dela
- [x] #4 Casa mostra primeiro a lista de compras e os saldos, e as demais seções continuam acessíveis
- [x] #5 Nova compra abre em tela própria, em etapas, com o valor de cada pessoa visível antes de salvar
- [x] #6 Os valores do rateio, dos saldos e dos relatórios são os mesmos de antes para os mesmos dados
- [x] #7 Quem é leitor continua sem ver ações que não pode usar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Coleções abre pela lista, com carrossel de fotos recentes, e criar ou editar fica em folha. Casa abre em Resumo (lista de compras e saldos), com Compras, Estoque, Cardápio e Mais em abas; a compra virou um passo a passo de quatro etapas com o valor de cada pessoa antes de salvar. Nenhum cálculo, contrato ou regra mudou (ADR-138). Verificado: etapas do pnpm check, E2E em desktop e celular, telas afetadas em Firefox e WebKit e ensaio de backup. Cinco testes falharam uma vez com a máquina carregada e passaram ao repetir. Não verificado: aparelho físico e site publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
