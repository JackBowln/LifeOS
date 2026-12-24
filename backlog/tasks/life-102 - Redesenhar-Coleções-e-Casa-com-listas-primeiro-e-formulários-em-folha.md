---
id: LIFE-102
title: Redesenhar Coleções e Casa com listas primeiro e formulários em folha
status: To Do
assignee: []
created_date: '2026-12-24T12:56:15Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Coleções abre pelas coleções e seus itens, com carrossel de fotos, e Casa abre pelo que precisa de atenção. Criar e editar passam para folhas, sem mudar cálculos nem dados.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Coleções abre pela lista de coleções; Nova coleção, Cadastrar por foto, campos e armazenamento saem da página principal, mas continuam a no máximo dois toques
- [ ] #2 Uma coleção com fotos mostra um carrossel com as imagens mais recentes, e tocar em uma abre o item
- [ ] #3 Criar e editar item abre em folha, com foto, catálogo e código de barras funcionando dentro dela
- [ ] #4 Casa mostra primeiro a lista de compras e os saldos, e as demais seções continuam acessíveis
- [ ] #5 Nova compra abre em tela própria, em etapas, com o valor de cada pessoa visível antes de salvar
- [ ] #6 Os valores do rateio, dos saldos e dos relatórios são os mesmos de antes para os mesmos dados
- [ ] #7 Quem é leitor continua sem ver ações que não pode usar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
