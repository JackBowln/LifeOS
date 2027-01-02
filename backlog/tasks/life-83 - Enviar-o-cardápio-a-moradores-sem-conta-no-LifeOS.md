---
id: LIFE-83
title: Enviar o cardápio a moradores sem conta no LifeOS
status: Done
assignee: []
created_date: '2026-12-22T22:25:43Z'
updated_date: '2027-01-02T04:38:25Z'
field_updated_at:
  status: '2027-01-02T04:38:25.952Z'
  content: '2027-01-02T04:38:25.952Z'
labels:
  - casa
milestone: m-2
dependencies:
  - LIFE-63
priority: low
type: feature
ordinal: 83000
workflow_history:
  - at: '2026-12-22T22:25:43Z'
    status: To Do
  - at: '2027-01-02T04:38:25Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O envio da LIFE-63 vai só para membros do espaço com e-mail confirmado. A Casa 6 tinha uma lista de endereços. Como o cadastro é aberto, uma lista livre permitiria spam (ADR-101).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Só recebe quem confirmou o próprio endereço
- [x] #2 Quem recebe pode sair da lista
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O dono do espaço convida um endereço, e a pessoa só recebe o cardápio depois de aceitar na página pública /cardapio-email. Cada envio traz o link de saída, e quem saiu não é convidado de novo pelo mesmo espaço. Endereços e tokens ficam só no servidor (ADR-171). Testado com funções e banco no emulador; nenhum e-mail real foi enviado. Não publicado: funções antes do site, e entregar a outras pessoas exige domínio verificado no Resend.
<!-- SECTION:FINAL_SUMMARY:END -->
